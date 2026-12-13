import { test as base } from '@playwright/test';
import { VyteHost } from './support/vyte-api';

export { expect } from '@playwright/test';

/** `host`: a freshly signed-up host whose events and guests belong to this test alone. */
export const test = base.extend<{ host: VyteHost }>({
  host: async ({ request }, provide) => {
    await provide(await VyteHost.signUp(request));
  },
});
