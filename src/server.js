const http = require('http');
const { Server } = require('socket.io');
const storage = require('./config/storage');
const attachRealtime = require('./realtime');
const createApp = require('./app');

async function listen(server, port, attemptsRemaining = 10) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      server.removeListener('error', onError);
      if (error.code === 'EADDRINUSE' && attemptsRemaining > 0) {
        console.warn(`Port ${port} is in use; trying ${port + 1}.`);
        setTimeout(() => {
          listen(server, port + 1, attemptsRemaining - 1).then(resolve, reject);
        }, 200);
        return;
      }
      reject(error);
    };

    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
}

async function start() {
  await storage.initializeStorage();
  let app;
  const server = http.createServer((req, res) => app(req, res));
  const io = new Server(server);
  const { userSockets } = attachRealtime(io);
  app = createApp(io, userSockets);

  const port = Number.parseInt(process.env.PORT, 10) || 3000;
  await listen(server, port);
  console.log(`EngiNet is ready at http://localhost:${port}`);

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down EngiNet.`);
    io.close(async () => {
      try {
        await storage.close();
      } catch (error) {
        console.error('Failed to close storage cleanly:', error);
        process.exitCode = 1;
      }
    });
  }
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error) => {
  console.error('Unable to start EngiNet:', error);
  storage.close().catch((closeError) => {
    console.error('Failed to close storage after startup error:', closeError);
  }).finally(() => {
    process.exitCode = 1;
  });
});
