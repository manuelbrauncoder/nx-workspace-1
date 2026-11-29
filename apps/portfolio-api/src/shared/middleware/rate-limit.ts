import { createRateLimit } from '@server/core/middleware/rate-limit';
import { config } from '../../config/index.js';

/** Keeps the contact form from being used to flood the inbox; counted per client IP. */
export const contactRateLimit = createRateLimit({
  windowMinutes: config.rateLimit.contactWindowMinutes,
  maxRequests: config.rateLimit.contactMaxRequests,
  message: 'Too many messages, please try again later',
});

/** Keeps one client from filling the statistics with made-up page views; counted per client IP. */
export const pageViewsRateLimit = createRateLimit({
  windowMinutes: config.rateLimit.pageViewsWindowMinutes,
  maxRequests: config.rateLimit.pageViewsMaxRequests,
  message: 'Too many page views, please try again later',
});
