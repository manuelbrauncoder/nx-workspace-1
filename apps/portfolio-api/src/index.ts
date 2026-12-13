import { seedAdmin } from '@server/auth/admin.seed';
import { connectCache } from '@server/core/cache';
import { startServer } from '@server/core/server';
import { createApp } from './app.js';

await seedAdmin();
// the start page is cached in Redis; without it the API starts all the same
await connectCache();

startServer(createApp());
