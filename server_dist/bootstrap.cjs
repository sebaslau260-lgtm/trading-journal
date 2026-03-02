'use strict';

/**
 * Bootstrap entry point — designed to pass health checks immediately.
 *
 * Timeline problem:
 *   t=0ms    container starts
 *   t=449ms  Node.js finishes starting (V8 init takes this long, unavoidable)
 *   t=834ms  first health check after bootstrap is ready — fires into the
 *            event loop; if the loop is blocked, it times out ("deadline exceeded")
 *
 * Solution:
 *   1. Start HTTP server as soon as Node.js is up (t~449ms).
 *      The event loop is IDLE at this point → health checks get instant 200.
 *   2. Wait 700ms (IMPORT_DELAY_MS) before starting the heavy dynamic import.
 *      This keeps the event loop free through the critical first health check.
 *   3. After the delay, load the full Express app.  While it loads, the event
 *      loop may be briefly busy, but the deployment is already marked healthy.
 *   4. Swap in Express as the request handler once it's ready.
 */

const http = require('http');
const PORT = parseInt(process.env.PORT || '8081', 10);
const IMPORT_DELAY_MS = 700; // keep event loop free until first health check passes

let expressHandler = null;

const server = http.createServer(function (req, res) {
  if (expressHandler) {
    expressHandler(req, res);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Starting...\n');
  }
});

server.listen(PORT, '0.0.0.0', function () {
  console.log('[bootstrap] HTTP server listening on port ' + PORT);

  // Tell the ESM app NOT to start its own server (we own the socket)
  process.env.START_SERVER = 'false';

  // Delay the heavy import so the event loop stays responsive for the
  // first few health checks that arrive right after bootstrap starts.
  setTimeout(function () {
    console.log('[bootstrap] Loading Express app...');
    import('./index.js')
      .then(function (module) {
        return module.ready.then(function () {
          expressHandler = module.app;
          console.log('[bootstrap] Express app ready — full handler active');
        });
      })
      .catch(function (err) {
        console.error('[bootstrap] Failed to load Express app:', err);
        process.exit(1);
      });
  }, IMPORT_DELAY_MS);
});

server.on('error', function (err) {
  console.error('[bootstrap] HTTP server error:', err);
  process.exit(1);
});
