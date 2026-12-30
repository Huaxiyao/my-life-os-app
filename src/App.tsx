import { useCallback, useEffect, useRef, useState } from 'react';
import { createItem, deleteItem, getExport, getState, importBackup, updateItem } from './api';
import { MODULE_COPY, MODULE_THEME_COLOR, WEEKDAYS } from './constants';
import { dateKey, todayStr } from './utils';
import type { AppData, Collection, ModuleName, Task } from './types';
import TasksView from './components/TasksView';
import FinanceView from './components/FinanceView';
import WinsView from './components/WinsView';
import QuickSpend from './components/QuickSpend';

const EMPTY: AppData = { tasks: [], wins: [], finance: [] };

function NavIcon({ name }: { name: ModuleName }) {
  const common = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'tasks':
      return <svg {...common}><path d="M9 11.5l2.5 2.5L17 8.5" /><circle cx="12" cy="12" r="8.5" /></svg>;
    case 'finance':
      return <svg {...common}><circle cx="12" cy="12" r="8.5" /><path d="M8.5 8.5L12 12l3.5-3.5M12 12v5M9 12h6M9 14.5h6" /></svg>;
    case 'wins':
      return <svg {...common}><path d="M12 3.6l2.5 5.1 5.6.8-4 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4-4 5.6-.8z" /></svg>;
  }
}

const NAV: { key: ModuleName; label: string }[] = [
  { key: 'tasks', label: '任务管理' },
  { key: 'finance', label: '财务管理' },
  { key: 'wins', label: '成功记录' },
];

export default function App() {
  const [data, setData] = useState<AppData>(EMPTY);
  const [module, setModule] = useState<ModuleName>('tasks');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getState()
      .then((state) => setData(state))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    document.title = `my-life-os · ${MODULE_COPY[module].title}`;
    document.documentElement.dataset.module = module;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', MODULE_THEME_COLOR[module]);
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
      `导入会用「${file.name}」里的数据覆盖现在全部内容：任务、财务、成功记录都会被替换掉。\n\n建议先备份。确定继续吗？`,
    );
    if (!confirmed) return;
    try {
      const payload = JSON.parse(await file.text());
      const state = await importBackup(payload);
      setData(state);
      notify('备份已导入');
    } catch (err) {
      notify(`导入失败：${(err as Error).message}`);
    }
  }, [notify]);

  if (error) {
    return (
      <div className="loading-screen">
        <h1>连不上本地服务</h1>
        <p>{error}</p>
        <p>先运行 <code>npm run dev</code>，再从终端给出的地址打开。</p>
      </div>
    );
  }

  const copy = MODULE_COPY[module];
  const now = new Date();
  const openToday = data.tasks.filter((task: Task) => !task.done && task.when && task.when.slice(0, 10) <= todayStr()).length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">m</span>
          <span className="brand-name">my-life-os</span>
        </div>
        <nav className="module-nav" aria-label="功能模块">
          {NAV.map((item) => (
            <button
              key={item.key}
              className={`nav-item${module === item.key ? ' active' : ''}`}
              type="button"
              onClick={() => setModule(item.key)}
              aria-current={module === item.key ? 'page' : undefined}
            >
              <NavIcon name={item.key} />
              <span className="nav-label-text">{item.label}</span>
              {item.key === 'tasks' && openToday > 0 && <span className="nav-count">{openToday}</span>}
            </button>
          ))}
        </nav>
        <div className="backup-actions">
          <button className="text-btn" type="button" onClick={() => fileInput.current?.click()}>导入备份</button>
          <button className="text-btn" type="button" onClick={exportAll}>导出备份</button>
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
      </aside>

      <div className="workspace">
        <header className="topbar">
          <h1>{copy.title}</h1>
          <p className="topbar-meta">
            <span>{now.getMonth() + 1}月{now.getDate()}日 · {WEEKDAYS[now.getDay()]}</span>
          </p>
          <p className="module-subtitle">{copy.subtitle}</p>
        </header>

        <main id="mainContent">
          {module === 'tasks' && (
            <TasksView tasks={data.tasks} notify={notify} add={add} patch={patch} remove={remove} />
          )}
          {module === 'finance' && (
            <FinanceView finance={data.finance} notify={notify} add={add} patch={patch} remove={remove} />
          )}
          {module === 'wins' && (
            <WinsView wins={data.wins} notify={notify} add={add} patch={patch} remove={remove} />
          )}
        </main>
      </div>

      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
      {module !== 'finance' && <QuickSpend add={add} notify={notify} />}
    </div>
  );
}
