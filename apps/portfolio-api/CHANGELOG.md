## 3.7.0 (2026-12-14)

### 🚀 Features

- **portfolio-api:** stricter console texts, private switched-off greeting ([9da0aa6](https://github.com/manuelbrauncoder/nx-workspace-1/commit/9da0aa6))
- **portfolio-api:** console greeting in the SEO settings ([c47363b](https://github.com/manuelbrauncoder/nx-workspace-1/commit/c47363b))

## 3.6.0 (2026-12-13)

### 🚀 Features

- **portfolio-api:** cache the start page content in Redis ([24c7dd1](https://github.com/manuelbrauncoder/nx-workspace-1/commit/24c7dd1))

## 3.5.0 (2026-12-11)

### 🚀 Features

- **portfolio-web:** edit SEO and the away title in the admin ([9bca8ec](https://github.com/manuelbrauncoder/nx-workspace-1/commit/9bca8ec))

## 3.4.1 (2026-12-05)

No changes in this app itself, only in the shared libs it uses.

## 3.4.0 (2026-11-29)

### 🚀 Features

- **portfolio-api:** keep only known sources of a referrer ([3149ff6](https://github.com/manuelbrauncoder/nx-workspace-1/commit/3149ff6))
- **portfolio-api:** own page view counter without cookies ([f772f33](https://github.com/manuelbrauncoder/nx-workspace-1/commit/f772f33))

## 3.3.0 (2026-11-24)

### 🚀 Features

- **portfolio-api:** add tags to projects ([6e99aeb](https://github.com/manuelbrauncoder/nx-workspace-1/commit/6e99aeb))

## 3.2.0 (2026-11-21)

### 🚀 Features

- **portfolio-api:** hero role in the CMS, unused hero and settings fields removed ([9a5376e](https://github.com/manuelbrauncoder/nx-workspace-1/commit/9a5376e))

## 3.1.0 (2026-11-20)

### 🚀 Features

- **portfolio-api:** add a draft state for projects ([4710e75](https://github.com/manuelbrauncoder/nx-workspace-1/commit/4710e75))

## 3.0.1 (2026-11-19)

### 🩹 Fixes

- **workspace:** runtime images no longer ship npm, corepack and yarn ([2995ed0](https://github.com/manuelbrauncoder/nx-workspace-1/commit/2995ed0))
- **portfolio-api:** contact form answers right away, mail over STARTTLS on port 587 ([55d965f](https://github.com/manuelbrauncoder/nx-workspace-1/commit/55d965f))

# 3.0.0 (2026-11-18)

### 🚀 Features

- ⚠️  **portfolio-api:** several sortable images and a rich-text description per project ([5796b27](https://github.com/manuelbrauncoder/nx-workspace-1/commit/5796b27))
- **server-auth:** account links for closed sign-up ([cdddc2b](https://github.com/manuelbrauncoder/nx-workspace-1/commit/cdddc2b))

### 🩹 Fixes

- **server-core:** sanitize rich text in one place with the contract's link rules ([1135c17](https://github.com/manuelbrauncoder/nx-workspace-1/commit/1135c17))

### ⚠️  Breaking Changes

- **portfolio-api:** several sortable images and a rich-text description per project  ([5796b27](https://github.com/manuelbrauncoder/nx-workspace-1/commit/5796b27))
  `projects.items[].image` is replaced by `images`, and
  `projects.items[].description` is HTML. Release together with the portfolio-web update.

# 2.0.0 (2026-11-07)

### 🩹 Fixes

- ⚠️  run the express-api-base and portfolio-api images as the unprivileged user node ([47f9235](https://github.com/manuelbrauncoder/nx-workspace-1/commit/47f9235))

### ⚠️  Breaking Changes

- run the express-api-base and portfolio-api images as the unprivileged user node  ([47f9235](https://github.com/manuelbrauncoder/nx-workspace-1/commit/47f9235))
  the uploads folder mounted at /app/uploads must belong to uid 1000. Run
  `sudo chown -R 1000:1000 <folder>` on the host once before deploying, otherwise uploads fail
  with EACCES.

## 1.2.0 (2026-11-04)

### 🚀 Features

- **server-core:** report the app version in /health ([588c31e](https://github.com/manuelbrauncoder/nx-workspace-1/commit/588c31e))