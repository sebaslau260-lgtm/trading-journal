'use strict';

/**
 * Bootstrap entry point — designed to pass health checks immediately.
 *
 * Strategy:
 *   1. require() the pre-bundled server (synchronous, ~50ms after V8 init).
 *   2. Set expressHandler = app immediately — the /health route is registered
 *      synchronously at module load, so health checks pass right away.
 *   3. Start listening. configure() (middleware + route registration) runs
 *      async in the background. All real API routes work once it resolves.
 *
 * Total time to first 200: V8 init (~500ms) + require (~50ms) = ~550ms.
 * No artificial delay needed.
 */

const http = require('http');
const PORT = parseInt(process.env.PORT || '8081', 10);

// Tell the ESM server not to start its own HTTP server.
process.env.START_SERVER = 'false';

// Synchronously load the fully-bundled server.
// /health is registered at module load, so expressHandler is ready immediately.
const serverModule = require('./server.cjs');
const expressHandler = serverModule.app;

const server = http.createServer(function (req, res) {
  expressHandler(req, res);
});

server.listen(PORT, '0.0.0.0', function () {
  console.log('[bootstrap] HTTP server listening on port ' + PORT);
});

// Log when all routes (API etc.) are fully registered.
serverModule.ready
  .then(function () {
    console.log('[bootstrap] All routes registered — server fully ready');
  })
  .catch(function (err) {
    console.error('[bootstrap] Server setup failed:', err);
    process.exit(1);
  });

server.on('error', function (err) {
  console.error('[bootstrap] HTTP server error:', err);
  process.exit(1);
});
