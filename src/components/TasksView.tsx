import { useState } from 'react';
import { Modal } from './Common';
import { fmtShort, nowIso, todayStr, uid, weekdayName } from '../utils';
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

const isOverdue = (task: Task) => Boolean(!task.done && task.when && task.when.slice(0, 10) < todayStr());

function dueLabel(task: Task): string {
  if (!task.when) return '未排期';
  const date = task.when.slice(0, 10);
  if (date < todayStr()) return `逾期 · ${fmtShort(date)}`;
  if (date === todayStr()) return task.when.includes('T') ? `今天 ${task.when.split('T')[1].slice(0, 5)}` : '今天';
  return `${fmtShort(date)} ${weekdayName(date)}`;
}

export default function TasksView({ tasks, notify, add, patch, remove }: Props) {
  const [filter, setFilter] = useState<'today' | 'inbox' | 'all'>('today');
  const [text, setText] = useState('');
  const [when, setWhen] = useState('');
  const [editing, setEditing] = useState<Task | null>(null);
  const [editText, setEditText] = useState('');
  const [editWhen, setEditWhen] = useState('');

  const today = todayStr();
  const inbox = tasks.filter((task) => !task.done && !task.when).length;
  const openToday = tasks.filter((task) => !task.done && task.when && task.when.slice(0, 10) <= today).length;

  const visible = tasks.filter((task) => {
    if (filter === 'inbox') return !task.done && !task.when;
    if (filter === 'all') return true;
    return Boolean(task.when && task.when.slice(0, 10) <= today);
  }).sort(sortTasks);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    const saved = await add('tasks', {
      id: uid(), text: value, when, done: false, createdAt: nowIso(), completedAt: null,
    });
    if (!saved) return;
    setText('');
    setWhen('');
  }

  function openEditor(task: Task) {
    setEditing(task);
    setEditText(task.text);
    setEditWhen(task.when.includes('T') ? task.when.slice(0, 16) : task.when ? `${task.when}T23:59` : '');
  }

  async function saveEditor(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || !editText.trim()) return;
    const saved = await patch('tasks', editing.id, { text: editText.trim(), when: editWhen });
    if (!saved) return;
    setEditing(null);
  }

  async function toggle(task: Task, checked: boolean) {
    await patch('tasks', task.id, { done: checked, completedAt: checked ? nowIso() : null });
  }

  async function removeTask(task: Task) {
    if (!window.confirm(`删除「${task.text}」？`)) return;
    await remove('tasks', task.id);
  }

  return (
    <section className="module-view" aria-label="任务管理">
      <div className="toolbar-line">
        <div className="segmented" role="group" aria-label="任务筛选">
          <button type="button" className={filter === 'today' ? 'active' : ''} onClick={() => setFilter('today')}>
            今天{openToday ? ` ${openToday}` : ''}
          </button>
          <button type="button" className={filter === 'inbox' ? 'active' : ''} onClick={() => setFilter('inbox')}>
            收件箱{inbox ? ` ${inbox}` : ''}
          </button>
          <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>全部</button>
        </div>
      </div>

      <form className="task-compose" onSubmit={create}>
        <label className="sr-only" htmlFor="taskText">新任务</label>
        <input id="taskText" type="text" maxLength={120} autoComplete="off" placeholder="脑子里正挂着什么事？一句话写下来" value={text} onChange={(e) => setText(e.target.value)} />
        <input id="taskWhen" aria-label="安排到哪天，留空放进收件箱" className="date-inline" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} title="留空就放进收件箱" />
        <button className="btn btn-primary" type="submit">{when ? '安排这天' : '先收进来'}</button>
      </form>
      <p className="compose-note">{when ? '已选日期：会出现在那天的「今天」里' : '不选时间就是先放进收件箱，等有空再安排。'}</p>

      <div className="task-rows">
        {visible.map((task) => (
          <div className={`task-row task-row-full${task.done ? ' is-done' : ''}`} key={task.id}>
            <label className="task-check">
              <input type="checkbox" checked={task.done} aria-label={`完成任务：${task.text}`} onChange={(e) => void toggle(task, e.target.checked)} />
            </label>
            <p className="task-text">{task.text}</p>
            <div className="task-side">
              {task.done
                ? <span className="quiet-text">已完成</span>
                : task.when
                  ? <span className={isOverdue(task) ? 'tag-danger' : 'quiet-text'}>{dueLabel(task)}</span>
                  : <span className="quiet-text">收件箱</span>}
              {!task.done && (
                <button className="text-btn" type="button" onClick={() => openEditor(task)}>{task.when ? '改期' : '安排'}</button>
              )}
              <button className="text-btn danger subtle" type="button" onClick={() => void removeTask(task)}>删除</button>
            </div>
          </div>
        ))}
      </div>
      {visible.length === 0 && (
        <p className="blank-line">
          {filter === 'inbox' ? '收件箱清空了，脑子里的事都有了去处。' : filter === 'today' ? '今天没有到期或逾期的事。要不要去收件箱挑一件排上来？' : '还没有任何任务。'}
        </p>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.when ? '调整安排' : '安排到哪天'}>
        <form onSubmit={saveEditor}>
          <div className="form-field">
            <label htmlFor="taskEditText">要做什么</label>
            <input id="taskEditText" type="text" maxLength={120} required value={editText} onChange={(e) => setEditText(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="taskEditWhen">时间</label>
            <input id="taskEditWhen" type="datetime-local" value={editWhen} onChange={(e) => setEditWhen(e.target.value)} />
            <small>清空时间就退回收件箱。</small>
          </div>
          <div className="dialog-actions">
            <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>取消</button>
            <button className="btn btn-primary" type="submit">保存</button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
