// Shared rate-limit counters in Postgres.
// The default store keeps counts in process memory. On Vercel every request can land
// on a fresh instance, so those limits are effectively never reached. Use this store
// for the few limits that protect against abuse (login, password reset, exports):
// one small upsert per call is acceptable there, but not for every API request.
const pool = require('../db');

class PgRateLimitStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.localKeys = false; // counts are shared between instances
    this.ready = null;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  _ensure() {
    if (!this.ready) {
      this.ready = pool.raw.query(
        `CREATE TABLE IF NOT EXISTS public.rate_limits (
           key TEXT PRIMARY KEY, hits INTEGER NOT NULL, reset_at TIMESTAMPTZ NOT NULL)`
      ).catch((e) => { this.ready = null; throw e; });
    }
    return this.ready;
  }

  async increment(key) {
    await this._ensure();
    const { rows: [r] } = await pool.raw.query(
      `INSERT INTO public.rate_limits AS rl (key, hits, reset_at)
       VALUES ($1, 1, NOW() + ($2 || ' milliseconds')::interval)
       ON CONFLICT (key) DO UPDATE SET
         hits     = CASE WHEN rl.reset_at <= NOW() THEN 1 ELSE rl.hits + 1 END,
         reset_at = CASE WHEN rl.reset_at <= NOW() THEN NOW() + ($2 || ' milliseconds')::interval ELSE rl.reset_at END
       RETURNING hits, reset_at`,
      [this.prefix + key, String(this.windowMs)]
    );
    if (Math.random() < 0.01) {
      pool.raw.query('DELETE FROM public.rate_limits WHERE reset_at < NOW() - INTERVAL \'1 day\'').catch(() => {});
    }
    return { totalHits: r.hits, resetTime: r.reset_at };
  }

  async decrement(key) {
    await this._ensure();
    await pool.raw.query('UPDATE public.rate_limits SET hits = GREATEST(hits - 1, 0) WHERE key = $1', [this.prefix + key]);
  }

  async resetKey(key) {
    await this._ensure();
    await pool.raw.query('DELETE FROM public.rate_limits WHERE key = $1', [this.prefix + key]);
  }
}

// Tests and local runs without a shared database keep the in-memory default.
const sharedStore = (prefix) => (process.env.NODE_ENV === 'test' ? undefined : new PgRateLimitStore(prefix));

module.exports = { PgRateLimitStore, sharedStore };
