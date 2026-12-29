import { useCallback, useEffect, useRef, useState } from 'react';
import { createItem, deleteItem, getExport, getState, importBackup, updateItem } from './api';
import { MODULE_COPY } from './constants';
import { currentWeekBounds, dateKey, todayStr } from './utils';
import { applyTheme, readInitialTheme, THEMES, type ThemeKey } from './themes';
import type { AppData, Collection, ModuleName, Review, Task } from './types';
import HomeView from './components/HomeView';
import TasksView from './components/TasksView';
import FinanceView from './components/FinanceView';
import WinsView from './components/WinsView';
import SopsView from './components/SopsView';
import ReviewView from './components/ReviewView';
import QuickSpend from './components/QuickSpend';

const EMPTY: AppData = { sops: [], wins: [], tasks: [], finance: [], reviews: [] };

const NAV: { key: ModuleName; index: string; label: string; hint: string }[] = [
  { key: 'home', index: '00', label: '今日总览', hint: '先看这一页，再决定做什么' },
  { key: 'tasks', index: '01', label: '任务管理', hint: '今天只看排得下的事' },
  { key: 'finance', index: '02', label: '财务管理', hint: '先记全，再谈优化' },
  { key: 'wins', index: '03', label: '成功记录', hint: '把已做到的事攒成证据' },
  { key: 'sops', index: '04', label: '个人 SOP', hint: '重复的事，少费一点脑' },
  { key: 'review', index: '05', label: '每周复盘', hint: '整个系统只靠这一步串起来' },
];

export default function App() {
  const [data, setData] = useState<AppData>(EMPTY);
  const [module, setModule] = useState<ModuleName>('home');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useState<ThemeKey>(readInitialTheme);
  const timer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    getState()
      .then((state) => setData(state))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    document.title = MODULE_COPY[module].documentTitle;
  }, [module]);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  const reportError = useCallback((prefix: string, err: unknown) => {
    const message = (err as Error)?.message || '请确认本地服务还在运行';
    notify(`${prefix}：${message}`);
  }, [notify]);

  const add = useCallback(async <T,>(collection: Collection, item: unknown): Promise<T | null> => {
    try {
      const saved = await createItem<T>(collection, item);
      setData((prev) => ({ ...prev, [collection]: [saved, ...(prev[collection] as unknown[])] } as AppData));
      return saved;
    } catch (err) {
      reportError('写入失败', err);
      return null;
    }
  }, [reportError]);

  const patch = useCallback(async <T,>(collection: Collection, id: string, changes: unknown): Promise<T | null> => {
    try {
      const saved = await updateItem<T>(collection, id, changes);
      setData((prev) => ({
        ...prev,
        [collection]: (prev[collection] as { id: string }[]).map((item) => (item.id === id ? saved : item)),
      } as AppData));
      return saved;
    } catch (err) {
      reportError('保存失败', err);
      return null;
    }
  }, [reportError]);

  const remove = useCallback(async (collection: Collection, id: string): Promise<boolean> => {
    try {
      await deleteItem(collection, id);
      setData((prev) => ({
        ...prev,
        [collection]: (prev[collection] as { id: string }[]).filter((item) => item.id !== id),
      } as AppData));
      return true;
    } catch (err) {
      reportError('删除失败', err);
      return false;
    }
  }, [reportError]);

  const saveReview = useCallback(async (review: Review): Promise<Review | null> => {
    const weekStart = review.weekStart || currentWeekBounds().start;
    try {
      const exists = data.reviews.some((item) => item.weekStart === weekStart);
      const saved = exists
        ? await updateItem<Review>('reviews', weekStart, review)
        : await createItem<Review>('reviews', review);
      setData((prev) => ({
        ...prev,
        reviews: exists
          ? prev.reviews.map((item) => (item.weekStart === weekStart ? saved : item))
          : [...prev.reviews, saved],
      }));
      return saved;
    } catch (err) {
      reportError('复盘保存失败', err);
      return null;
    }
  }, [data.reviews, reportError]);

  const exportAll = useCallback(async () => {
    try {
      const payload = await getExport();
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `my-life-os-全量备份-${dateKey(new Date())}.json`;
      link.click();
      URL.revokeObjectURL(url);
      notify('已导出全部数据');
    } catch (err) {
      reportError('导出失败', err);
    }
  }, [notify, reportError]);

  const importAll = useCallback(async (file: File) => {
    const confirmed = window.confirm(
      `导入会用「${file.name}」里的数据覆盖现在全部内容：任务、财务、成功记录、SOP、每周复盘都会被替换掉。\n\n建议先点「导出全部」留一份备份。确定继续吗？`,
    );
    if (!confirmed) return;
    try {
      const payload = JSON.parse(await file.text());
      const state = await importBackup(payload);
      setData(state);
      notify('备份已导入，数据已更新');
    } catch (err) {
      notify(`导入失败：${(err as Error).message}`);
    }
  }, [notify]);

  const review = data.reviews.find((item) => item.weekStart === currentWeekBounds().start);
  const reviewDone = review?.doneSteps.length || 0;
  const openToday = data.tasks.filter((task: Task) => !task.done && task.when && task.when.slice(0, 10) <= todayStr()).length;

  if (error) {
    return (
      <div className="loading-screen">
        <h1>连不上本地服务</h1>
        <p>{error}</p>
        <p>请先运行 <code>npm run dev</code>，再从 Vite 给出的地址打开。</p>
      </div>
    );
  }

  const copy = MODULE_COPY[module];
  const states: Partial<Record<ModuleName, string>> = {
    tasks: `${openToday} 件`,
    sops: `${data.sops.length} 张`,
    review: `${reviewDone} / 3`,
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand" aria-label="my-life-os">
          <div className="brand-mark" aria-hidden="true">m<span>/</span></div>
          <div>
            <p className="brand-name">my-life-os</p>
            <p className="brand-tag">把日子过成可迭代的小系统</p>
          </div>
        </div>
        <nav className="module-nav" aria-label="功能模块">
          <p className="nav-label">MY SYSTEM / 我的系统</p>
          {NAV.map((item) => (
            <button
              key={item.key}
              className={`nav-item${module === item.key ? ' active' : ''}${item.key === 'review' ? ' nav-review' : ''}`}
              type="button"
              onClick={() => setModule(item.key)}
              aria-current={module === item.key ? 'page' : undefined}
            >
              <span className="nav-index">{item.index}</span>
              <span className="nav-copy">{item.label}<small>{item.hint}</small></span>
              <span className="nav-state">{states[item.key] || (item.key === 'finance' ? '按周' : item.key === 'wins' ? '可用' : 'TODAY')}</span>
            </button>
          ))}
        </nav>
        <div className="palette-picker">
          <p className="palette-label">配色 · 素材库</p>
          <div className="palette-swatches" role="group" aria-label="界面配色">
            {THEMES.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`palette-dot${theme === item.key ? ' is-active' : ''}`}
                style={{ background: `linear-gradient(135deg, ${item.swatches[1]} 0%, ${item.swatches[2]} 100%)` }}
                title={item.source}
                aria-label={item.name}
                aria-pressed={theme === item.key}
                onClick={() => setTheme(item.key)}
              />
            ))}
          </div>
          <p className="palette-name">{THEMES.find((item) => item.key === theme)?.name}</p>
        </div>
        <div className="local-note">
          <span className="local-dot" aria-hidden="true" />
          <div><strong>LOCAL SERVER</strong><p>数据存在本机 SQLite 数据库里</p></div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="page-heading">
            <p className="module-kicker">{copy.kicker}</p>
            <h1>{copy.title}</h1>
            <p className="module-description">{copy.description}</p>
          </div>
          <div className="top-actions" aria-label="数据备份">
            <button className="btn btn-ghost" type="button" onClick={() => fileInput.current?.click()} title="从备份恢复">导入全部</button>
            <button className="btn btn-ghost" type="button" onClick={exportAll} title="导出整个系统的备份">导出全部</button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importAll(file);
                event.target.value = '';
              }}
            />
          </div>
        </header>

        <main id="mainContent">
          {module === 'home' && (
            <HomeView data={data} notify={notify} add={add} patch={patch} go={setModule} />
          )}
          {module === 'tasks' && (
            <TasksView tasks={data.tasks} notify={notify} add={add} patch={patch} remove={remove} />
          )}
          {module === 'finance' && (
            <FinanceView data={data} notify={notify} add={add} patch={patch} remove={remove} />
          )}
          {module === 'wins' && (
            <WinsView wins={data.wins} notify={notify} add={add} patch={patch} remove={remove} />
          )}
          {module === 'sops' && (
            <SopsView sops={data.sops} notify={notify} add={add} patch={patch} remove={remove} />
          )}
          {module === 'review' && (
            <ReviewView data={data} saveReview={saveReview} go={setModule} />
          )}
        </main>

        <footer className="foot">
          <span>四个模块靠每周 20 分钟复盘串成一个回路。</span>
          <span>数据存在本机数据库，仍然要定期导出备份。</span>
        </footer>
      </div>

      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      {module !== 'review' && <QuickSpend add={add} notify={notify} />}
    </div>
  );
}
