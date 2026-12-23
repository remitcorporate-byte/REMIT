import rateLimit from 'express-rate-limit';

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number(process.env.GENERAL_RATE_LIMIT_MAX || 100),
  // Paystack sends one event per salary from a few addresses. Webhooks are
  // authenticated by signature, so a big payroll must not be throttled.
  // Render polls the health routes every few seconds and restarts the API if
  // they answer 429.
  skip: (req) => /^\/api\/v1\/(webhooks\/|(health|ready)(\?|$))/.test(req.originalUrl),
  message: {
    success: false,
    error: 'Too many requests, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
  message: {
    success: false,
    error: 'Too many auth attempts, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
