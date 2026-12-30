const activeStores = new Set();

const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 10,
  keyGenerator,
  message = 'Terlalu banyak permintaan. Silakan coba lagi nanti.',
  skipSuccessfulRequests = false,
  shouldCount = null
} = {}) => {
  const hits = new Map();
  activeStores.add(hits);

  const sweep = () => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  };

  const cleanupTimer = setInterval(sweep, Math.min(windowMs, 5 * 60 * 1000));
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  const getEntry = (key) => {
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    return entry;
  };

  const middleware = (req, res, next) => {
    const key = String(typeof keyGenerator === 'function' ? keyGenerator(req) : (req.ip || 'unknown'));
    const entry = getEntry(key);

    if (entry.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        message,
        error: message,
        retry_after_seconds: retryAfterSec
      });
    }

    if (typeof shouldCount === 'function') {
      res.on('finish', () => {
        if (res.statusCode !== 429 && shouldCount(req, res)) {
          const current = getEntry(key);
          current.count += 1;
        }
      });
    } else if (skipSuccessfulRequests) {
      res.on('finish', () => {
        if (res.statusCode >= 400 && res.statusCode !== 429) {
          const current = getEntry(key);
          current.count += 1;
        }
      });
    } else {
      entry.count += 1;
    }

    return next();
  };

  middleware.reset = () => hits.clear();
  return middleware;
};

const resetAllRateLimiters = () => {
  for (const store of activeStores) {
    store.clear();
  }
};

module.exports = {
  createRateLimiter,
  resetAllRateLimiters
};
