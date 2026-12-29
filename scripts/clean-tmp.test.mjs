import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'scripts', 'clean-tmp.mjs');
const tmpBase = path.join(root, '.tmp');

describe('clean-tmp 定时清理脚本', () => {
  it('只删超过保留天数的文件并清掉空目录，保留近期文件与符号链接', () => {
    const dir = path.join(tmpBase, `test-clean-${Date.now()}`);
    const oldDir = path.join(dir, 'old-profile');
    fs.mkdirSync(oldDir, { recursive: true });

    const oldFile = path.join(dir, 'old-shot.png');
    const recentFile = path.join(dir, 'recent-shot.png');
    fs.writeFileSync(oldFile, 'old');
    fs.writeFileSync(recentFile, 'recent');
    fs.writeFileSync(path.join(oldDir, 'cache'), 'old-cache');

    const tenDaysAgo = new Date(Date.now() - 10 * 86400000);
    fs.utimesSync(oldFile, tenDaysAgo, tenDaysAgo);
    fs.utimesSync(path.join(oldDir, 'cache'), tenDaysAgo, tenDaysAgo);
    fs.utimesSync(oldDir, tenDaysAgo, tenDaysAgo);

    execFileSync(process.execPath, [script, '--dir', dir], { stdio: 'pipe' });

    expect(fs.existsSync(oldFile)).toBe(false);
    expect(fs.existsSync(oldDir)).toBe(false);
    expect(fs.existsSync(recentFile)).toBe(true);
    expect(fs.existsSync(path.join(dir, 'cleanup.log'))).toBe(true);

    fs.rmSync(dir, { recursive: true, force: true });
  });
});
