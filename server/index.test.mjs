import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

// 测试用的临时库统一放在项目 .tmp/ 下，由 clean-tmp 定时清掉残留
const TMP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.tmp');

let server;
let closeDb;
let base;
let tmpRoot;
let dataDir;
let distDir;

const INDEX_HTML = '<!doctype html><title>my-life-os</title>';

function rawGet(rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: server.address().port, path: rawPath, method: 'GET' },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function api(method, pathname, body) {
  const init = { method };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(base + pathname, init);
  return { status: res.status, body: await res.json() };
}

function weekKey(date = new Date()) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
}

beforeAll(async () => {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  tmpRoot = fs.mkdtempSync(path.join(TMP_ROOT, 'server-test-'));
  dataDir = path.join(tmpRoot, 'data');
  distDir = path.join(tmpRoot, 'dist');
  fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(distDir, 'index.html'), INDEX_HTML);
  fs.writeFileSync(path.join(distDir, 'assets', 'app-abc123.js'), 'console.log(1)');
  fs.writeFileSync(path.join(tmpRoot, 'package.json'), '{"secret":"outside dist"}');

  process.env.MYLIFEOS_DATA_DIR = dataDir;
  process.env.MYLIFEOS_DIST_DIR = distDir;
  ({ server, close: closeDb } = await import('./index.mjs'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => {
  server.close();
  server.closeAllConnections?.();
  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe('初始状态', () => {
  it('三个集合都是空数组', async () => {
    const { status, body } = await api('GET', '/api/state');
    expect(status).toBe(200);
    expect(body).toEqual({ tasks: [], wins: [], finance: [] });
  });
});

describe('任务增改删', () => {
  it('POST 创建、GET 列出、PUT 局部更新、DELETE 删除', async () => {
    const created = await api('POST', '/api/tasks', { text: '写周报', when: '2026-12-30' });
    expect(created.status).toBe(201);
    const id = created.body.id;
    expect(typeof id).toBe('string');
    expect(created.body).toMatchObject({ text: '写周报', when: '2026-12-30', done: false, completedAt: null });
    expect(created.body.createdAt).toBeTruthy();

    const listed = await api('GET', '/api/tasks');
    expect(listed.body.map((t) => t.id)).toEqual([id]);

    const updated = await api('PUT', `/api/tasks/${id}`, { done: true, completedAt: '2026-12-30T01:00:00.000Z' });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ id, text: '写周报', when: '2026-12-30', done: true });
    expect(updated.body.completedAt).toBe('2026-12-30T01:00:00.000Z');

    const removed = await api('DELETE', `/api/tasks/${id}`);
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual({ ok: true });
    expect((await api('GET', '/api/tasks')).body).toEqual([]);
  });

  it('PUT 不存在的记录返回 404', async () => {
    const res = await api('PUT', '/api/tasks/no-such-id', { done: true });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('记录不存在');
  });
});

describe('校验与错误码', () => {
  it('未知模块 404', async () => {
    const res = await api('GET', '/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('模块不存在');
  });

  it('已砍掉的旧模块也 404', async () => {
    for (const old of ['sops', 'reviews', 'home']) {
      const res = await api('GET', `/api/${old}`);
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('模块不存在');
    }
  });

  it('不支持的方法 405', async () => {
    const res = await api('PATCH', '/api/tasks');
    expect(res.status).toBe(405);
  });

  it('请求体不是合法 JSON 返回 400', async () => {
    const res = await api('POST', '/api/tasks', '{');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('JSON 格式不对');
  });

  it('空请求体按空对象处理', async () => {
    const res = await api('POST', '/api/wins');
    expect(res.status).toBe(201);
    expect(res.body.star).toBe(false);
    await api('DELETE', `/api/wins/${res.body.id}`);
  });
});

describe('归一化', () => {
  it('财务：旧分类映射口袋、未知口袋落自由花、金额不为负、摊分至少 1 周', async () => {
    const old = await api('POST', '/api/finance', { amount: 25, category: '餐饮', description: '午饭', covers: 0 });
    expect(old.body).toMatchObject({ amount: 25, pocket: '吃饭', covers: 1 });
    expect(old.body.id).toBeTruthy();

    const unknown = await api('POST', '/api/finance', { amount: -5, pocket: '不存在', description: 'x' });
    expect(unknown.body.amount).toBe(0);
    expect(unknown.body.pocket).toBe('自由花');

    const valid = await api('POST', '/api/finance', { amount: 60, pocket: '月卡', covers: 4, auto: true });
    expect(valid.body).toMatchObject({ amount: 60, pocket: '月卡', covers: 4, auto: true });

    for (const id of [old.body.id, unknown.body.id, valid.body.id]) await api('DELETE', `/api/finance/${id}`);
  });

  it('任务：文字去空格并截到 120 字，非字符串的时间清空', async () => {
    const res = await api('POST', '/api/tasks', { text: `  ${'长'.repeat(130)}  `, when: 5 });
    expect(res.body.text).toHaveLength(120);
    expect(res.body.when).toBe('');
    await api('DELETE', `/api/tasks/${res.body.id}`);
  });

  it('成功记录：非法日期回落到今天', async () => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const res = await api('POST', '/api/wins', { text: '早起了', happenedOn: '不是日期', star: 1 });
    expect(res.body.happenedOn).toBe(today);
    expect(res.body.star).toBe(true);
  });
});

describe('导出、导入与快照', () => {
  it('导出是 full v4 格式，只含三个集合', async () => {
    const res = await api('GET', '/api/export');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ app: 'my-life-os', format: 'full', version: 4 });
    expect(res.body.exportedAt).toBeTruthy();
    expect(Object.keys(res.body.data).sort()).toEqual(['finance', 'tasks', 'wins']);
  });

  it('每次写入后生成按周快照，内容与当前状态一致', async () => {
    const file = path.join(dataDir, 'backups', `my-life-os-${weekKey()}.json`);
    expect(fs.existsSync(file)).toBe(true);
    const snapshot = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(snapshot).toMatchObject({ app: 'my-life-os', format: 'full', version: 4 });
    expect(snapshot.data).toEqual((await api('GET', '/api/state')).body);
  });

  it('导入覆盖现有数据，只取三个集合：过滤旧收入流水、映射旧分类、丢掉旧 SOP 与复盘', async () => {
    const backup = {
      format: 'full', version: 3,
      data: {
        tasks: [{ id: 't1', text: '导入的任务', when: '2026-12-29' }],
        finance: [
          { id: 'f1', date: '2026-12-28', amount: 20, category: '餐饮', description: '食堂' },
          { id: 'f2', date: '2026-12-28', amount: 10, category: '交通', description: '公交' },
          { id: 'f3', date: '2026-12-28', amount: 500, type: 'income', description: '生活费' },
        ],
        wins: [{ id: 'w1', text: '导入的成功', happenedOn: '2026-12-29' }],
        sops: [{ id: 's1', name: '旧的 SOP', steps: ['a'] }],
        reviews: [{ id: '2026-12-21', weekStart: '2026-12-21', finding: '旧复盘' }],
      },
    };
    const res = await api('POST', '/api/import', backup);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['finance', 'tasks', 'wins']);
    expect(res.body.tasks.map((t) => t.id)).toEqual(['t1']);
    expect(res.body.finance.map((f) => f.pocket)).toEqual(['吃饭', '自由花']);
    expect(res.body.wins.map((w) => w.id)).toEqual(['w1']);
  });

  it('导入的不是备份对象返回 400，且不改动现有数据', async () => {
    const before = (await api('GET', '/api/state')).body;
    for (const bad of [{ hello: 'world' }, { data: [] }]) {
      const res = await api('POST', '/api/import', bad);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('不是完整的 my-life-os 备份');
    }
    expect((await api('GET', '/api/state')).body).toEqual(before);
  });
});

describe('静态托管', () => {
  it('根路径返回 index.html 且不缓存', async () => {
    const res = await rawGet('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.body).toBe(INDEX_HTML);
  });

  it('带 hash 的资源长缓存', async () => {
    const res = await rawGet('/assets/app-abc123.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('不存在的路径回落到 index.html', async () => {
    const res = await rawGet('/some/spa/route');
    expect(res.status).toBe(200);
    expect(res.body).toBe(INDEX_HTML);
  });

  it('路径穿越的几种写法都拿不到 dist 外的文件', async () => {
    for (const attempt of ['/../package.json', '/..%2fpackage.json', '/..%5cpackage.json', '/assets/../../package.json', '/%2e%2e/package.json']) {
      const res = await rawGet(attempt);
      expect(res.body).not.toContain('outside dist');
      expect(res.body).toBe(INDEX_HTML);
    }
  });

  it('前端未构建时给出 404 提示', async () => {
    const emptyDist = path.join(tmpRoot, 'empty-dist');
    fs.mkdirSync(emptyDist, { recursive: true });
    const prev = process.env.MYLIFEOS_DIST_DIR;
    process.env.MYLIFEOS_DIST_DIR = emptyDist;
    const { server: bare, close: closeBare } = await import('./index.mjs?nobuild');
    process.env.MYLIFEOS_DIST_DIR = prev;
    bare.listen(0, '127.0.0.1');
    await once(bare, 'listening');
    try {
      const res = await new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: bare.address().port, path: '/' }, (r) => {
          let body = '';
          r.setEncoding('utf8');
          r.on('data', (c) => { body += c; });
          r.on('end', () => resolve({ status: r.statusCode, body }));
        }).on('error', reject);
      });
      expect(res.status).toBe(404);
      expect(res.body).toContain('前端尚未构建');
    } finally {
      bare.close();
      bare.closeAllConnections?.();
      closeBare();
    }
  });
});
