const http = require('http');
const { WebSocketServer } = require('ws');
const { PORT } = require('./config/environment');
const { handleConnection } = require('./signaling/ws-handler');

// Create lightweight HTTP server for status health check
const server = http.createServer((req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'healthy', uptime: process.uptime() }));
  } else {
    res.writeHead(404);
    res.end();
  }
});

// Attach WebSocket server
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  // Attach default heartbeat flag
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  handleConnection(ws);
});

// Configure continuous connection sweep (ping every 30 seconds)
const interval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      console.log('[HEARTBEAT] Pruning unresponsive socket');
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on('close', () => {
  clearInterval(interval);
});

// Handle systems shutdowns gracefully
const shutdown = () => {
  console.log('[SERVER] Shutting down signaling server...');
  clearInterval(interval);
  wss.close(() => {
    server.close(() => {
      console.log('[SERVER] Off.');
      process.exit(0);
    });
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, () => {
  console.log(`[SERVER] Signaling server running on port ${PORT}`);
});
