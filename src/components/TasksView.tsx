import { useState } from 'react';
import { Modal } from './Common';
import { fmtShort, isThisWeek, nowIso, todayStr, uid, weekdayName } from '../utils';
import type { Task } from '../types';

interface Props {
  tasks: Task[];
  notify: (message: string) => void;
  add: <T,>(collection: 'tasks', item: unknown) => Promise<T | null>;
  patch: <T,>(collection: 'tasks', id: string, changes: unknown) => Promise<T | null>;
  remove: (collection: 'tasks', id: string) => Promise<boolean>;
}

const sortTasks = (a: Task, b: Task) => {
  if (a.done !== b.done) return a.done ? 1 : -1;
  return (a.when || '9999-12-31T23:59').localeCompare(b.when || '9999-12-31T23:59');
};

const overdue = (task: Task) => Boolean(!task.done && task.when && task.when.slice(0, 10) < todayStr());

function taskMeta(task: Task): string {
  const parts: string[] = [];
  if (!task.when) parts.push('收件箱');
  else {
    const date = task.when.slice(0, 10);
    if (date < todayStr()) parts.push(`已逾期 · ${fmtShort(date)}`);
    else if (date === todayStr()) parts.push('今天');
    else parts.push(`${fmtShort(date)} · ${weekdayName(date)}`);
    if (task.when.includes('T')) parts.push(task.when.split('T')[1].slice(0, 5));
  }
  if (task.done) parts.push('已完成');
  return parts.join(' · ');
}

export default function TasksView({ tasks, notify, add, patch, remove }: Props) {
  const [filter, setFilter] = useState<'today' | 'inbox' | 'all'>('today');
  const [text, setText] = useState('');
  const [when, setWhen] = useState('');
  const [editing, setEditing] = useState<Task | null>(null);
  const [editText, setEditText] = useState('');
  const [editWhen, setEditWhen] = useState('');

  const today = todayStr();
  const openToday = tasks.filter((task) => !task.done && task.when && task.when.slice(0, 10) <= today).length;
  const inbox = tasks.filter((task) => !task.done && !task.when).length;
  const doneWeek = tasks.filter((task) => task.completedAt && isThisWeek(task.completedAt)).length;

  const visible = tasks.filter((task) => {
    if (filter === 'inbox') return !task.done && !task.when;
    if (filter === 'all') return true;
    return Boolean(task.when && task.when.slice(0, 10) <= today);
  }).sort(sortTasks);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return notify('先写一句要做的事');
    const saved = await add('tasks', {
      id: uid(), text: value, when, done: false, createdAt: nowIso(), completedAt: null,
    });
    if (!saved) return;
    setText('');
    setWhen('');
    notify(when ? '已安排好' : '已放进收件箱');
  }

  function openEditor(task: Task) {
    setEditing(task);
    setEditText(task.text);
    setEditWhen(task.when.includes('T') ? task.when.slice(0, 16) : task.when ? `${task.when}T23:59` : '');
  }

  async function saveEditor(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const value = editText.trim();
    if (!value) return notify('任务还需要一句话');
    const saved = await patch('tasks', editing.id, { text: value, when: editWhen });
    if (!saved) return;
    setEditing(null);
    notify(editWhen ? '已重新安排' : '已退回收件箱');
  }

  async function toggle(task: Task, checked: boolean) {
    await patch('tasks', task.id, { done: checked, completedAt: checked ? nowIso() : null });
  }

  async function removeTask(task: Task) {
    if (!window.confirm(`删除「${task.text}」？`)) return;
    if (!await remove('tasks', task.id)) return;
    notify('已删除这条任务');
  }

  return (
    <section className="module-view" aria-label="任务管理">
      <div className="module-toolbar">
        <p className="stats-line">{openToday} 件今天未完成 / {inbox} 件收件箱 / 本周完成 {doneWeek} 件</p>
        <div className="segmented">
          {([['today', '今天'], ['inbox', '收件箱'], ['all', '全部']] as const).map(([key, label]) => (
            <button key={key} className={filter === key ? 'active' : ''} type="button" onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
      </div>

      <form className="capture-panel" onSubmit={create}>
        <div className="capture-main">
          <label className="field-label" htmlFor="taskText">先收进来，再决定什么时候做</label>
          <input id="taskText" type="text" maxLength={120} autoComplete="off" placeholder="一句话：研究一下 localStorage 怎么存数组" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="capture-details">
          <label className="inline-field" htmlFor="taskWhen">安排到哪天
            <input id="taskWhen" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          <p className="form-hint">留空就进收件箱；填了日期会出现在「今天」。</p>
          <button className="btn btn-primary" type="submit">收进来</button>
        </div>
      </form>

      <div className="task-list">
        {visible.map((task) => (
          <article className={`task-row${task.done ? ' is-done' : ''}`} key={task.id}>
            <label className="task-check">
              <input type="checkbox" checked={task.done} aria-label={`完成任务：${task.text}`} onChange={(e) => void toggle(task, e.target.checked)} />
            </label>
            <div className="task-body">
              <p className="task-text">{task.text}</p>
              <p className={`task-meta${overdue(task) ? ' is-overdue' : ''}`}>{taskMeta(task)}</p>
            </div>
            <div className="task-actions">
              <button className="text-btn" type="button" onClick={() => openEditor(task)}>{task.when ? '改期' : '安排'}</button>
              <button className="text-btn danger" type="button" onClick={() => void removeTask(task)}>删除</button>
            </div>
          </article>
        ))}
      </div>
      {visible.length === 0 && (
        <div className="empty-state compact">
          <span className="empty-index" aria-hidden="true">--</span>
          <div>
            <p className="eyebrow">CLEAR ENOUGH</p>
            <h2>这个筐现在是空的</h2>
            <p>空不是问题。先把脑子里悬着的那一句写进来，再继续做。</p>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} kicker="TASK EDITOR / 任务" title={editing?.when ? '调整这件事的安排' : '安排这件事'}>
        <form onSubmit={saveEditor}>
          <div className="form-field">
            <label htmlFor="taskEditText">任务</label>
            <input id="taskEditText" type="text" maxLength={120} required value={editText} onChange={(e) => setEditText(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="taskEditWhen">安排到哪天 / 什么时候</label>
            <input id="taskEditWhen" type="datetime-local" value={editWhen} onChange={(e) => setEditWhen(e.target.value)} />
            <small>留空就退回收件箱，等复盘时再排。</small>
          </div>
          <div className="dialog-actions">
            <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>取消</button>
            <button className="btn btn-primary" type="submit">保存安排</button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
