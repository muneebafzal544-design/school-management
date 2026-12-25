// Express 4 does not catch rejected promises from async handlers: the request
// then hangs forever. This makes every async route/middleware forward its
// rejection to next(err) so the normal error handler answers the request.
const Layer = require('express/lib/router/layer');

if (!Layer.prototype.__asyncPatched) {
  Layer.prototype.__asyncPatched = true;
  Layer.prototype.handle_request = function handle(req, res, next) {
    const fn = this.handle;
    if (fn.length > 3) return next();
    try {
      const out = fn(req, res, next);
      if (out && typeof out.then === 'function') out.then(undefined, next);
    } catch (err) {
      next(err);
    }
  };
}
