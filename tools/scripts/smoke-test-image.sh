#!/usr/bin/env bash
# Starts the Docker image of an app the way a deployment does and checks that it answers. The
# tests of the source never start the image, so this catches what only breaks inside it: a file
# the Dockerfile does not copy, a runtime package missing from apps/<app>/package.json, a native
# module (argon2, sharp) without a binary for Alpine, a wrong CMD.
#
#   bash tools/scripts/smoke-test-image.sh <app> [image]
#
# Without an image, it builds apps/<app>/Dockerfile as nx1-<app>:smoke first. CI runs it for the
# affected apps of a pull request and for the app of a release tag before the push.
#
# API (an app with drizzle.config.ts): a throwaway Postgres, the production example config with
# a random admin password, `node dist/scripts/migrate.js`, `node dist/scripts/seed.js` if the
# image has it, then GET /health must answer with the version from apps/<app>/package.json.
# Web: the config built into the image, then a server-rendered 404 page, the runtime config and
# robots.txt. The pages that load data are left out: no API runs next to the web image.
set -euo pipefail

app="${1:-}"
image="${2:-}"
if [ -z "$app" ]; then
  echo "usage: bash tools/scripts/smoke-test-image.sh <app> [image]" >&2
  exit 2
fi

root="$(cd "$(dirname "$0")/../.." && pwd)"
app_dir="$root/apps/$app"
run_id="smoke-$app-$$"
work="$(mktemp -d)"
started=""

log() { printf '==> %s\n' "$*"; }

fail() {
  if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
    echo "::error::Smoke test of $app: $*"
  else
    echo "Smoke test of $app failed: $*" >&2
  fi
  exit 1
}

cleanup() {
  for container in $started; do
    docker rm -f "$container" >/dev/null 2>&1 || true
  done
  docker network rm "$run_id" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

# Prints the last lines of a container's log, so a failed start shows why.
show_logs() {
  echo "--- last log lines of $1 ---" >&2
  docker logs --tail 60 "$1" >&2 2>&1 || true
}

# The host port Docker picked for a published container port.
host_port() {
  local mapping
  mapping="$(docker port "$1" "$2/tcp" | head -n 1)"
  echo "${mapping##*:}"
}

# Requests a URL, writes the body to $work/body and prints the status code (000 without answer).
http_status() {
  curl --silent --max-time 10 --output "$work/body" --write-out '%{http_code}' "$1" || true
}

# Waits up to 60 seconds until the container answers on the URL with any HTTP status.
wait_for_http() {
  local container="$1" url="$2" status
  for _ in $(seq 1 60); do
    if [ "$(docker inspect --format '{{.State.Running}}' "$container")" != "true" ]; then
      show_logs "$container"
      fail "the container stopped while starting"
    fi
    status="$(http_status "$url")"
    if [ "$status" != "000" ]; then
      return 0
    fi
    sleep 1
  done
  show_logs "$container"
  fail "no answer on $url after 60 seconds"
}

# Checks the status of a request and keeps the body in $work/body for further checks.
expect_status() {
  local container="$1" url="$2" expected="$3" status
  status="$(http_status "$url")"
  if [ "$status" != "$expected" ]; then
    show_logs "$container"
    echo "--- body ---" >&2
    head -c 2000 "$work/body" >&2 || true
    echo >&2
    fail "GET $url answered $status, expected $expected"
  fi
  log "GET ${url#http://127.0.0.1:*/} -> $status"
}

random_hex() {
  node -e 'process.stdout.write(require("node:crypto").randomBytes(24).toString("hex"))'
}

smoke_test_api() {
  local db="$run_id-db" api="$run_id-app" config="$work/config.json" port expected_version
  local example="$app_dir/config/production.example.json"
  [ -f "$example" ] || fail "missing $example"

  # The production example as the deployment uses it, with a password that passes the check of
  # seedAdmin() in production. Nothing else is changed, so a key the image cannot parse fails.
  node -e '
    const fs = require("node:fs");
    const [example, target, password] = process.argv.slice(1);
    const config = JSON.parse(fs.readFileSync(example, "utf8"));
    config.admin.password = password;
    fs.writeFileSync(target, JSON.stringify(config, null, 2), { mode: 0o644 });
  ' "$example" "$config" "$(random_hex)"
  port="$(node -p 'require(process.argv[1]).port' "$config")"
  expected_version="$(node -p 'require(process.argv[1]).version' "$app_dir/package.json")"

  docker network create "$run_id" >/dev/null
  log "Starting Postgres"
  started="$started $db"
  docker run --detach --name "$db" --network "$run_id" \
    --env POSTGRES_USER=app --env POSTGRES_PASSWORD=app --env POSTGRES_DB=app \
    postgres:18 >/dev/null
  # Over TCP: while it initializes, the image runs a temporary server on the socket only.
  for _ in $(seq 1 60); do
    if docker exec "$db" pg_isready --host 127.0.0.1 --username app --dbname app >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
  docker exec "$db" pg_isready --host 127.0.0.1 --username app --dbname app >/dev/null ||
    fail "Postgres did not start"

  # What docker-compose.prod.example.yml sets. SMTP_PASSWORD is required by portfolio-api while
  # mail.enabled is true; the API only connects when it sends a message, the others ignore it.
  local env_args=(
    --network "$run_id"
    --env NODE_ENV=production
    --env CONFIG_PATH=/app/config/production.json
    --env "DATABASE_URL=postgresql://app:app@$db:5432/app"
    --env "SESSION_SECRET=$(random_hex)"
    --env SMTP_PASSWORD=smoke-test
    --volume "$config:/app/config/production.json:ro"
  )

  log "Applying migrations"
  docker run --rm "${env_args[@]}" "$image" node dist/scripts/migrate.js ||
    fail "node dist/scripts/migrate.js failed"

  if docker run --rm "$image" test -f dist/scripts/seed.js; then
    log "Seeding"
    docker run --rm "${env_args[@]}" "$image" node dist/scripts/seed.js ||
      fail "node dist/scripts/seed.js failed"
  fi

  log "Starting the API"
  started="$started $api"
  docker run --detach --name "$api" "${env_args[@]}" --publish "127.0.0.1::$port" "$image" >/dev/null
  local url="http://127.0.0.1:$(host_port "$api" "$port")"
  wait_for_http "$api" "$url/health"
  expect_status "$api" "$url/health" 200

  local version
  version="$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).version' "$work/body")"
  [ "$version" = "$expected_version" ] ||
    fail "/health reports version $version, apps/$app/package.json says $expected_version"
  log "Version $version"
}

smoke_test_web() {
  local web="$run_id-app" port
  # The server renders a page after it fetched /config/app-config.json from the URL the request
  # came in on, behind Traefik the public host. Here that is 127.0.0.1:<port>, so the server
  # listens on the same free port inside the container as outside (PORT overrides the 4000 of
  # the Dockerfile).
  port="$(node -e '
    const server = require("node:net").createServer();
    server.listen(0, "127.0.0.1", () => {
      process.stdout.write(String(server.address().port));
      server.close();
    });
  ')"

  log "Starting the web server"
  started="$started $web"
  docker run --detach --name "$web" --env "PORT=$port" --env NG_ALLOWED_HOSTS=127.0.0.1 \
    --publish "127.0.0.1:$port:$port" "$image" >/dev/null
  local url="http://127.0.0.1:$port"
  wait_for_http "$web" "$url/config/app-config.json"

  expect_status "$web" "$url/config/app-config.json" 200
  expect_status "$web" "$url/robots.txt" 200
  # An unknown path renders the NotFound page on the server: the whole app starts, including
  # the runtime config, the shared texts and the session check against the (missing) API.
  expect_status "$web" "$url/smoke-test-page-that-does-not-exist" 404
  grep -q 'ng-server-context="ssr' "$work/body" ||
    fail "the 404 page was not rendered on the server"
}

[ -f "$app_dir/Dockerfile" ] || fail "no Dockerfile in apps/$app"

if [ -z "$image" ]; then
  image="nx1-$app:smoke"
  log "Building $image"
  docker build --file "$app_dir/Dockerfile" --tag "$image" "$root"
fi

if [ -f "$app_dir/drizzle.config.ts" ]; then
  smoke_test_api
else
  smoke_test_web
fi

log "Smoke test of $app passed"
