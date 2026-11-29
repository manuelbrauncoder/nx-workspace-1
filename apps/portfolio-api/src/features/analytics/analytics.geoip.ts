import { logger } from '@server/core/logger';
import maxmind, { type CountryResponse, type Reader } from 'maxmind';
import { config } from '../../config/index.js';

let reader: Promise<Reader<CountryResponse> | undefined> | undefined;

/**
 * Opens the country database once, on the first lookup. Without a configured file, or when it
 * cannot be read, every country stays unknown and the counter keeps working.
 */
function openReader(): Promise<Reader<CountryResponse> | undefined> {
  const file = config.analytics.geoipDatabase;
  if (!file) return Promise.resolve(undefined);
  return maxmind.open<CountryResponse>(file).catch((error: unknown) => {
    logger.warn({ err: error, file }, 'Could not open the GeoIP database, countries stay unknown');
    return undefined;
  });
}

/**
 * The ISO 3166 code of the country an IP address belongs to, or `null`. The address is only
 * looked up in the local file, never stored and never sent anywhere.
 */
export async function countryOf(ip: string | undefined): Promise<string | null> {
  if (!ip) return null;
  reader ??= openReader();
  const database = await reader;
  // Express reports IPv4 clients of a dual-stack socket as "::ffff:1.2.3.4".
  const address = ip.startsWith('::ffff:') ? ip.slice('::ffff:'.length) : ip;
  if (!database || !maxmind.validate(address)) return null;
  return database.get(address)?.country?.iso_code ?? null;
}
