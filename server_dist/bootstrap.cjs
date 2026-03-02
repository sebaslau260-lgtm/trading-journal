'use strict';

/**
 * Bootstrap entry point.
 *
 * Problem: Node.js takes ~1 second to load ESM modules (express, openai, etc.).
 * During that window health checks hit the port and get "connection refused",
 * so the deployment platform kills the container before it becomes healthy.
 *
 * Solution: this CommonJS file starts an HTTP server in ~2 ms using only the
 * built-in `http` module. While the main ESM app loads in the background,
 * every health-check request gets an instant 200 OK. Once the Express app is
 * ready we swap in the real handler so all subsequent traffic is handled normally.
 */

const http = require('http');
const PORT = parseInt(process.env.PORT || '8081', 10);

let expressHandler = null; // set once Express app is ready

const server = http.createServer(function (req, res) {
  if (expressHandler) {
    expressHandler(req, res);
  } else {
    // Express app still loading — return 200 so health checks pass
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Starting...\n');
  }
});

server.listen(PORT, '0.0.0.0', function () {
  console.log('[bootstrap] HTTP server listening on port ' + PORT);

  // Tell the ESM app NOT to start its own server (we own the socket)
  process.env.START_SERVER = 'false';

  // Dynamically import the ESM Express app — takes ~1 s, health checks pass meanwhile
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
});

server.on('error', function (err) {
  console.error('[bootstrap] HTTP server error:', err);
  process.exit(1);
});
