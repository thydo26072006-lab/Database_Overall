import { readFileSync } from 'node:fs';
import { loadEnv } from '../backend/src/config/load-env.js';
import { closeSqlServer, connectSqlServer } from '../backend/src/config/sql-server.js';

const config = loadEnv({ envFile: new URL('../backend/.env', import.meta.url) });
const pool = await connectSqlServer(config.db);

const scriptUrl = new URL('./01_Trigger_BoSung_NhanSu.sql', import.meta.url);
const script = readFileSync(scriptUrl, 'utf8');
const batches = script
  .split(/^\s*GO\s*$/im)
  .map((s) => s.trim())
  .filter(Boolean);

for (const batch of batches) {
  await pool.request().batch(batch);
}

const { recordset } = await pool.request().query(`
  SELECT name, OBJECT_NAME(parent_id) AS tableName, is_disabled
  FROM sys.triggers
  WHERE name LIKE 'trg_N4_%'
  ORDER BY name;
`);
console.log('Đã áp dụng trigger bổ sung vào CSDL', config.db.name + ':', recordset);
await closeSqlServer();
