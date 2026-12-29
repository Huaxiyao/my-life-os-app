import http from 'node:http';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dataDir = process.env.MYLIFEOS_DATA_DIR || path.join(root, 'data');
const dbPath = path.join(dataDir, 'mylifeos.db');
const backupDir = path.join(dataDir, 'backups');
const distDir = process.env.MYLIFEOS_DIST_DIR || path.join(root, 'dist');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`CREATE TABLE IF NOT EXISTS records (
  module TEXT NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (module, id)
)`);

const MODULES = ['sops', 'wins', 'tasks', 'finance', 'reviews'];
const POCKETS = ['吃饭', '自由花', '月卡', '话费', '储蓄', '基金'];
const OLD_CATEGORY_POCKET = {
  餐饮: '吃饭', 交通: '自由花', 购物: '自由花',
  学习: '自由花', 娱乐: '自由花', 其他: '自由花',
};

const text = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dateOrToday = (value) => {
  const s = text(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : today();
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function normSop(item) {
  const steps = Array.isArray(item.steps)
    ? item.steps.map((s) => text(s, 200)).filter(Boolean).slice(0, 6)
    : [];
  const now = new Date().toISOString();
  return {
    id: text(item.id, 80) || randomUUID(),
    name: text(item.name, 40), trigger: text(item.trigger, 100),
    steps, doneWhen: text(item.doneWhen, 200),
    version: Math.max(1, Number(item.version) || 1),
    runCount: Math.max(0, Number(item.runCount) || 0),
    lastCompletedAt: item.lastCompletedAt || null,
    checkedSteps: Array.isArray(item.checkedSteps)
      ? item.checkedSteps.filter((i) => Number.isInteger(i) && i >= 0 && i < steps.length) : [],
    createdAt: item.createdAt || now, updatedAt: item.updatedAt || item.createdAt || now,
  };
}

function normWin(item) {
  return {
    id: text(item.id, 80) || randomUUID(),
    text: text(item.text),
    happenedOn: dateOrToday(item.happenedOn),
    createdAt: item.createdAt || new Date().toISOString(),
    star: Boolean(item.star),
  };
}

function normTask(item) {
  return {
    id: text(item.id, 80) || randomUUID(),
    text: text(item.text, 120),
    when: typeof item.when === 'string' ? item.when : '',
    done: Boolean(item.done),
    createdAt: item.createdAt || new Date().toISOString(),
    completedAt: item.completedAt || null,
  };
}

function normFinance(item) {
  return {
    id: text(item.id, 80) || randomUUID(),
    date: dateOrToday(item.date),
    amount: Math.max(0, Number(item.amount) || 0),
    pocket: POCKETS.includes(item.pocket) ? item.pocket : (OLD_CATEGORY_POCKET[item.category] || '自由花'),
    covers: Math.max(1, Math.round(Number(item.covers) || 1)),
    auto: Boolean(item.auto),
    description: text(item.description, 120),
    createdAt: item.createdAt || new Date().toISOString(),
  };
}

function normReview(item) {
  return {
    id: dateOrToday(item.weekStart),
    weekStart: dateOrToday(item.weekStart),
    doneSteps: Array.isArray(item.doneSteps)
      ? item.doneSteps.filter((s) => ['finance', 'wins', 'sops'].includes(s)) : [],
    finding: text(item.finding || item.healthFinding, 200),
    adjustment: text(item.adjustment, 200),
    sopPick: text(item.sopPick, 80),
    updatedAt: item.updatedAt || null,
  };
}

const NORMALIZERS = { sops: normSop, wins: normWin, tasks: normTask, finance: normFinance, reviews: normReview };

function list(module) {
  return db.prepare('SELECT payload FROM records WHERE module = ? ORDER BY rowid').all(module)
    .map((row) => JSON.parse(row.payload));
}

function save(module, item) {
  const normalized = NORMALIZERS[module](item);
  db.prepare(`INSERT INTO records (module, id, payload) VALUES (?, ?, ?)
    ON CONFLICT(module, id) DO UPDATE SET payload = excluded.payload`)
    .run(module, normalized.id, JSON.stringify(normalized));
  return normalized;
}

function drop(module, id) {
  db.prepare('DELETE FROM records WHERE module = ? AND id = ?').run(module, id);
}

function state() {
  return Object.fromEntries(MODULES.map((module) => [module, list(module)]));
}

function weekKey(date = new Date()) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
}

// 每次写入后留一份按周的整库快照：数据库不是备份，这个才是误删时的兜底
function writeSnapshot() {
  try {
    fs.mkdirSync(backupDir, { recursive: true });
    const payload = {
      app: 'my-life-os', format: 'full', version: 3,
      exportedAt: new Date().toISOString(), data: state(),
    };
    fs.writeFileSync(path.join(backupDir, `my-life-os-${weekKey()}.json`), JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error(`快照写入失败：${error.message}`);
  }
}

function importBackup(payload) {
  const source = payload?.data;
  if (!source || typeof source !== 'object') throw new HttpError(400, '不是完整的 my-life-os 备份');
  const next = {};
  for (const module of MODULES) {
    const values = Array.isArray(source[module]) ? source[module] : [];
    next[module] = values
      .filter((item) => item && typeof item === 'object' && (module === 'reviews' || text(item.text || item.name || item.description || item.weekStart)))
      .map((item) => module === 'finance' && item.type === 'income' ? null : NORMALIZERS[module](item))
      .filter(Boolean);
  }
  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM records');
    for (const module of MODULES) for (const item of next[module]) save(module, item);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return state();
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      raw += chunk;
      if (raw.length > 8 * 1024 * 1024) {
        failed = true;
        raw = '';
        reject(new HttpError(413, '数据太大'));
      }
    });
    req.on('end', () => {
      if (failed) return;
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new HttpError(400, 'JSON 格式不对')); }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(data) });
  res.end(data);
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function serveStatic(res, pathname) {
  const dist = distDir;
  const indexFile = path.join(dist, 'index.html');
  if (!fs.existsSync(indexFile)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('前端尚未构建。开发时请运行 npm run dev 打开 Vite 地址。');
    return;
  }
  const requested = pathname === '/' ? '/index.html' : pathname;
  const file = path.resolve(dist, '.' + requested);
  const inside = file.startsWith(dist + path.sep);
  const isFile = inside && fs.existsSync(file) && fs.statSync(file).isFile();
  const target = isFile ? file : indexFile;
  const ext = path.extname(target);
  const noCache = ext === '.html' || ext === '.webmanifest';
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': noCache ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);

  try {
    if (!pathname.startsWith('/api/')) return serveStatic(res, pathname);

    if (pathname === '/api/state' && req.method === 'GET') return send(res, 200, state());
    if (pathname === '/api/export' && req.method === 'GET') {
      return send(res, 200, {
        app: 'my-life-os', format: 'full', version: 3,
        exportedAt: new Date().toISOString(), data: state(),
      });
    }
    if (pathname === '/api/import' && req.method === 'POST') {
      const state = importBackup(await readBody(req));
      writeSnapshot();
      return send(res, 200, state);
    }

    const parts = pathname.split('/').filter(Boolean);
    const module = parts[1];
    if (!MODULES.includes(module)) return send(res, 404, { error: '模块不存在' });
    const id = parts[2];

    if (req.method === 'GET' && !id) return send(res, 200, list(module));
    if (req.method === 'POST' && !id) {
      const item = save(module, await readBody(req));
      writeSnapshot();
      return send(res, 201, item);
    }
    if (req.method === 'PUT' && id) {
      const existing = list(module).find((item) => item.id === id);
      if (!existing) return send(res, 404, { error: '记录不存在' });
      const item = save(module, { ...existing, ...(await readBody(req)), id });
      writeSnapshot();
      return send(res, 200, item);
    }
    if (req.method === 'DELETE' && id) {
      drop(module, id);
      writeSnapshot();
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: '不支持的请求' });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    return send(res, status, { error: error.message || '请求失败' });
  }
});

const port = Number(process.env.PORT) || 3001;
const isMain = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isMain) {
  server.listen(port, () => {
    console.log(`my-life-os API 已启动：http://localhost:${port}（数据库 ${dbPath}）`);
    const lan = Object.values(os.networkInterfaces()).flat()
      .filter((net) => net && net.family === 'IPv4' && !net.internal)
      .map((net) => net.address);
    for (const address of lan) console.log(`手机连同一 WiFi 可打开：http://${address}:${port}`);
  });

  const cleanScript = path.join(here, '..', 'scripts', 'clean-tmp.mjs');
  const runCleanup = () => {
    execFile(process.execPath, [cleanScript, ...(process.env.MYLIFEOS_TMP_DIR ? ['--dir', process.env.MYLIFEOS_TMP_DIR] : [])], () => {});
  };
  runCleanup();
  setInterval(runCleanup, 24 * 3600 * 1000).unref();
}

export { server };
export const close = () => db.close();
