// 清理 .tmp 下超过保留天数的临时文件（截图、测试脚本、浏览器临时配置等）
// 用法：node scripts/clean-tmp.mjs [--dir <目录>] [--days <天数>] [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const targetDir = path.resolve(getArg('--dir', path.join(root, '.tmp')));
const keepDays = Number(getArg('--days', '7'));
const dryRun = args.includes('--dry-run');
const cutoff = Date.now() - keepDays * 86400000;
const LOG_NAME = 'cleanup.log';

if (!Number.isFinite(keepDays) || keepDays < 0) {
  console.error('保留天数必须是非负数字');
  process.exit(1);
}

let removedFiles = 0;
let removedDirs = 0;
let freedBytes = 0;
let skippedBusy = 0;

function walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    // 不跟随符号链接 / junction，避免顺着链接删到别处
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      let dirMtime = Infinity;
      try { dirMtime = fs.statSync(full).mtimeMs; } catch {}
      walk(full);
      try {
        if (fs.readdirSync(full).length === 0 && dirMtime < cutoff) {
          if (!dryRun) fs.rmdirSync(full);
          removedDirs++;
        }
      } catch {
        skippedBusy++;
      }
      continue;
    }
    if (entry.isFile() && entry.name !== LOG_NAME) {
      try {
        const stat = fs.statSync(full);
        if (stat.mtimeMs < cutoff) {
          if (!dryRun) fs.unlinkSync(full);
          removedFiles++;
          freedBytes += stat.size;
        }
      } catch {
        skippedBusy++;
      }
    }
  }
}

if (fs.existsSync(targetDir)) {
  walk(targetDir);
}

if (!dryRun) {
  fs.mkdirSync(targetDir, { recursive: true });
  const line = `${new Date().toISOString()} 清理完成：删文件 ${removedFiles} 个、空目录 ${removedDirs} 个（释放 ${(freedBytes / 1024).toFixed(1)} KB），占用跳过 ${skippedBusy} 个，保留 ${keepDays} 天以内文件\n`;
  const logPath = path.join(targetDir, LOG_NAME);
  let history = '';
  try {
    const prev = fs.readFileSync(logPath, 'utf8');
    history = prev.trim().split('\n').slice(-30).join('\n');
    history = history ? history + '\n' : '';
  } catch {}
  try {
    fs.writeFileSync(logPath, history + line, 'utf8');
  } catch {}
}

console.log(`${dryRun ? '[演练] ' : ''}${targetDir}：待删文件 ${removedFiles} 个、空目录 ${removedDirs} 个（约 ${(freedBytes / 1024).toFixed(1)} KB），占用跳过 ${skippedBusy} 个`);
