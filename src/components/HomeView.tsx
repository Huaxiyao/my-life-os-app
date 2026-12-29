import { useState } from 'react';
import { WEEKLY_PLAN, REVIEW_STEP_KEYS } from '../constants';
import {
  classifyFinance, currentWeekBounds, formatMoney, isThisWeek,
  lastWeekAdjustment, nowIso, todayStr, uid, weekFinanceTotal,
} from '../utils';
import type { AppData, Collection, ModuleName, Task } from '../types';

interface Props {
  data: AppData;
  notify: (message: string) => void;
  add: <T,>(collection: Collection, item: unknown) => Promise<T | null>;
  patch: <T,>(collection: Collection, id: string, changes: unknown) => Promise<T | null>;
  go: (module: ModuleName) => void;
}

const sortTasks = (a: Task, b: Task) => {
  if (a.done !== b.done) return a.done ? 1 : -1;
  return (a.when || '9999-12-31T23:59').localeCompare(b.when || '9999-12-31T23:59');
};

export default function HomeView({ data, notify, add, patch, go }: Props) {
  const [taskText, setTaskText] = useState('');
  const [amount, setAmount] = useState('');
  const [spendDesc, setSpendDesc] = useState('');

  const week = currentWeekBounds();
  const today = todayStr();
  const relevant = data.tasks
    .filter((task) => task.when && task.when.slice(0, 10) <= today && (!task.done || task.when.slice(0, 10) === today))
    .sort(sortTasks);
  const openToday = relevant.filter((task) => !task.done).length;
  const overdueCount = relevant.filter((task) => !task.done && task.when.slice(0, 10) < today).length;
  const weekSpend = weekFinanceTotal(data.finance, week.start);
  const weekWins = data.wins.filter((win) => isThisWeek(win.happenedOn)).length;
  const review = data.reviews.find((item) => item.weekStart === week.start);
  const reviewDone = review?.doneSteps.length || 0;
  const carryOver = lastWeekAdjustment(data.reviews, week.start);
  const carryOverQueued = carryOver
    ? data.tasks.some((task) => !task.done && task.text === carryOver.adjustment.trim())
    : false;

  const spendPreviewPocket = classifyFinance(spendDesc.trim() || '今日吃饭');

  async function carryOverToTask() {
    if (!carryOver || carryOverQueued) return;
    const saved = await add('tasks', {
      id: uid(), text: carryOver.adjustment.trim(), when: today, done: false, createdAt: nowIso(), completedAt: null,
    });
    if (!saved) return;
    notify('上周的调整已排进今天');
  }

  async function addTask(event: React.FormEvent) {
    event.preventDefault();
    const value = taskText.trim();
    if (!value) return;
    const saved = await add('tasks', {
      id: uid(), text: value, when: today, done: false, createdAt: nowIso(), completedAt: null,
    });
    if (!saved) return;
    setTaskText('');
  }

  async function quickSpend(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return notify('金额需要大于 0');
    const description = spendDesc.trim() || '今日吃饭';
    const pocket = classifyFinance(description);
    const saved = await add('finance', {
      id: uid(), date: today, amount: value, pocket,
      covers: 1, auto: true, description, createdAt: nowIso(),
    });
    if (!saved) return;
    setAmount('');
    setSpendDesc('');
    notify(`记下了：${formatMoney(value)} · ${pocket}`);
  }

  async function toggleTask(task: Task, checked: boolean) {
    await patch('tasks', task.id, { done: checked, completedAt: checked ? nowIso() : null });
  }

  return (
    <section className="module-view home-view" aria-label="今日总览">
      <div className="home-main">
        <section className="home-focus" aria-label="今天要做的事">
          <div className="section-line">
            <h2>今天要接住的事</h2>
            <div className="section-line-meta">
              {overdueCount > 0 && <span className="overdue-tag">{overdueCount} 件逾期</span>}
              <span className="quiet-text">{openToday ? `还剩 ${openToday} 件` : relevant.length ? '今天的都做完了' : ''}</span>
              <button className="text-btn" type="button" onClick={() => go('tasks')}>全部任务</button>
            </div>
          </div>

          {carryOver && (
            <div className="carry-over-band">
              <div>
                <span className="carry-over-label">上周复盘说下周要试</span>
                <p className="carry-over-text">{carryOver.adjustment.trim()}</p>
              </div>
              {carryOverQueued
                ? <span className="quiet-text">已排进今天</span>
                : <button className="btn btn-primary btn-sm" type="button" onClick={() => void carryOverToTask()}>排进今天</button>}
            </div>
          )}

          <form className="inline-compose" onSubmit={addTask}>
            <label className="sr-only" htmlFor="homeTaskText">添加今天的任务</label>
            <input id="homeTaskText" type="text" maxLength={120} autoComplete="off" placeholder="今天非做不可的是哪一件？写下来回车" value={taskText} onChange={(e) => setTaskText(e.target.value)} />
            <button className="btn btn-primary" type="submit">加上</button>
          </form>

          <div className="task-rows">
            {relevant.slice(0, 6).map((task) => (
              <div className={`task-row${task.done ? ' is-done' : ''}`} key={task.id}>
                <label className="task-check">
                  <input type="checkbox" checked={task.done} aria-label={`完成任务：${task.text}`} onChange={(e) => void toggleTask(task, e.target.checked)} />
                </label>
                <p className="task-text">{task.text}</p>
                {!task.done && task.when.slice(0, 10) < today && <span className="tag-danger">逾期</span>}
              </div>
            ))}
          </div>
          {relevant.length === 0 && (
            <p className="blank-line">今天还没排事。写下最要紧的一件就够，空着也可以。</p>
          )}
        </section>

        <section className="home-spend" aria-label="顺手记一笔">
          <div className="section-line">
            <h2>顺手记一笔</h2>
            <span className="quiet-text">本周已花 {formatMoney(weekSpend)}</span>
          </div>
          <form className="inline-compose spend-compose" onSubmit={quickSpend}>
            <label className="sr-only" htmlFor="homeFinanceAmount">金额</label>
            <input id="homeFinanceAmount" className="amount-field" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="金额" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <label className="sr-only" htmlFor="homeFinanceDesc">花在哪</label>
            <input id="homeFinanceDesc" type="text" maxLength={60} autoComplete="off" placeholder="花在哪了？留空算吃饭" value={spendDesc} onChange={(e) => setSpendDesc(e.target.value)} />
            <button className="btn btn-secondary" type="submit">记到「{spendPreviewPocket}」</button>
          </form>
        </section>
      </div>

      <aside className="home-side">
        <section className="week-loop" aria-label="本周进展">
          <h2>这一周走到哪了</h2>
          <div className="loop-chain">
            <div className="loop-node">
              <span className="loop-value">¥{Math.round(weekSpend)}</span>
              <span className="loop-caption">花了 / 500</span>
            </div>
            <span className="loop-arrow" aria-hidden="true">→</span>
            <div className="loop-node">
              <span className="loop-value">{weekWins}</span>
              <span className="loop-caption">做成的事</span>
            </div>
            <span className="loop-arrow" aria-hidden="true">→</span>
            <button className="loop-node is-action" type="button" onClick={() => go('review')}>
              <span className="loop-value">{reviewDone}/3</span>
              <span className="loop-caption">{reviewDone === 3 ? '去写结论' : '去复盘'}</span>
            </button>
          </div>
          <div className="progress-line" aria-hidden="true">
            <span style={{ width: `${(reviewDone / REVIEW_STEP_KEYS.length) * 100}%` }} />
          </div>
          <p className="loop-note">日常记下的流水和做成的事，周末在这里收成一个小调整。</p>
          {weekSpend / WEEKLY_PLAN.total >= 0.85 && (
            <p className="budget-alert">本周 500 预算已用去 {Math.round((weekSpend / WEEKLY_PLAN.total) * 100)}%</p>
          )}
        </section>
      </aside>
    </section>
  );
}
