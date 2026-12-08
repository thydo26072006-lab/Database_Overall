import { once } from 'node:events';
import { createServer } from 'node:http';
import process from 'node:process';
import { loadEnv } from './config/load-env.js';
import { closeSqlServer, connectSqlServer, getPool, loadSqlDriver } from './config/sql-server.js';
import { createApp } from './app.js';

const host = '127.0.0.1';
const shutdown = new AbortController();
const stopRequested = once(shutdown.signal, 'abort');
const stop = (signal) => shutdown.abort(signal);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

const config = loadEnv();
const sql = await loadSqlDriver(config.db.auth);

try {
  await connectSqlServer(config.db);
  console.log(`Đã kết nối SQL Server (${config.db.name}).`);
} catch (error) {
  console.error('Cảnh báo: Chưa kết nối được SQL Server khi khởi động:', error.message);
}

const app = createApp({
  corsOrigins: config.corsOrigins,
  getPool: async () => {
    try {
      return await getPool();
    } catch {
      return connectSqlServer(config.db);
    }
  },
  sql,
});

const server = createServer(app);
// Giữ tham chiếu vòng lặp sự kiện ổn định với driver native msnodesqlv8 trên Windows
const keepAlive = setInterval(() => {}, 60_000);

try {
  server.listen(config.appPort, host);
  await once(server, 'listening');
  console.log(`Backend v2 đang chạy tại http://${host}:${config.appPort}`);

  await Promise.race([
    stopRequested,
    once(server, 'error').then(([error]) => {
      throw error;
    }),
  ]);
} catch (error) {
  console.error(error?.code === 'EADDRINUSE' ? `Cổng ${config.appPort} đang được sử dụng.` : error?.message);
  process.exitCode = 1;
} finally {
  clearInterval(keepAlive);
  if (server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeSqlServer();
  process.off('SIGINT', stop);
  process.off('SIGTERM', stop);
}
