import { useState } from 'react';
import { WEEKLY_PLAN, REVIEW_STEP_KEYS, WEEKDAYS } from '../constants';
import {
  currentWeekBounds, formatMoney, getWeekNumber, isThisWeek,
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

  const now = new Date();
  const week = currentWeekBounds();
  const today = todayStr();
  const relevant = data.tasks
    .filter((task) => task.when && task.when.slice(0, 10) <= today && (!task.done || task.when.slice(0, 10) === today))
    .sort(sortTasks);
  const doneCount = relevant.filter((task) => task.done).length;
  const weekSpend = weekFinanceTotal(data.finance, week.start);
  const weekWins = data.wins.filter((win) => isThisWeek(win.happenedOn)).length;
  const weekTasksDone = data.tasks.filter((task) => task.completedAt && isThisWeek(task.completedAt)).length;
  const review = data.reviews.find((item) => item.weekStart === week.start);
  const reviewDone = review?.doneSteps.length || 0;
  const carryOver = lastWeekAdjustment(data.reviews, week.start);
  const carryOverQueued = carryOver
    ? data.tasks.some((task) => !task.done && task.text === carryOver.adjustment.trim())
    : false;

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
    if (!value) return notify('先写一句要做的事');
    const saved = await add('tasks', {
      id: uid(), text: value, when: today, done: false, createdAt: nowIso(), completedAt: null,
    });
    if (!saved) return;
    setTaskText('');
    notify('已放进今天');
  }

  async function quickSpend(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return notify('金额需要大于 0');
    const description = spendDesc.trim() || '今日吃饭';
    const saved = await add('finance', {
      id: uid(), date: today, amount: value, pocket: '吃饭',
      covers: 1, auto: true, description, createdAt: nowIso(),
    });
    if (!saved) return;
    setAmount('');
    setSpendDesc('');
    notify(`记下了：${formatMoney(value)} · 吃饭`);
  }

  async function toggleTask(task: Task, checked: boolean) {
    await patch('tasks', task.id, { done: checked, completedAt: checked ? nowIso() : null });
  }

  return (
    <section className="module-view" aria-label="今日总览">
      <div className="day-strip">
        <div>
          <p className="eyebrow">WEEK {getWeekNumber(now)} / 本周</p>
          <p className="day-line">{now.getFullYear()} 年 {now.getMonth() + 1} 月 {now.getDate()} 日 · {WEEKDAYS[now.getDay()]}</p>
        </div>
        <p className="day-note">今天不需要把四个模块都填满。接住真正发生的事就够了。</p>
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-main">
          <section className="ledger-panel today-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">TODAY / 今天</p>
                <h2>今天要接住的事</h2>
              </div>
              <button className="link-btn" type="button" onClick={() => go('tasks')}>全部任务 →</button>
            </div>
            <form className="quick-line" onSubmit={addTask}>
              <label className="sr-only" htmlFor="homeTaskText">添加今天的任务</label>
              <input id="homeTaskText" type="text" maxLength={120} autoComplete="off" placeholder="写一件今天要做的事，回车加入" value={taskText} onChange={(e) => setTaskText(e.target.value)} />
              <button className="btn btn-primary" type="submit">加入今天</button>
            </form>
            <div className="compact-task-list">
              {relevant.slice(0, 5).map((task) => (
                <div className={`compact-task${task.done ? ' is-done' : ''}`} key={task.id}>
                  <label className="compact-task-check">
                    <input type="checkbox" checked={task.done} aria-label={`完成任务：${task.text}`} onChange={(e) => void toggleTask(task, e.target.checked)} />
                  </label>
                  <span className="compact-task-text">{task.text}</span>
                  <span className="compact-task-time">{task.when?.slice(0, 10) === today ? '今天' : '已逾期'}</span>
                </div>
              ))}
            </div>
            {relevant.length === 0 && <div className="inline-empty">今天暂时没有排任务。空着也可以，先把真正重要的那件写下来。</div>}
            <p className="panel-footnote">{doneCount} / {relevant.length} 件已完成 · 今天排不下就往后挪</p>
          </section>

          {carryOver && (
            <section className="ledger-panel carry-over-panel" aria-label="上周复盘调整">
              <div className="carry-over-main">
                <p className="eyebrow">CARRY OVER / 上周的小调整</p>
                <p className="carry-over-text">{carryOver.adjustment.trim()}</p>
              </div>
              <div className="carry-over-actions">
                {carryOverQueued
                  ? <span className="carry-over-done">已在待办里</span>
                  : <button className="btn btn-secondary" type="button" onClick={() => void carryOverToTask()}>排进今天</button>}
                <button className="text-btn" type="button" onClick={() => go('review')}>去看复盘</button>
              </div>
            </section>
          )}

          <section className="ledger-panel today-panel quick-spend-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">SPEND / 今天花了多少</p>
                <h2>顺手记一笔</h2>
              </div>
              <button className="link-btn" type="button" onClick={() => go('finance')}>全部流水 →</button>
            </div>
            <form className="quick-line" onSubmit={quickSpend}>
              <label className="sr-only" htmlFor="homeFinanceAmount">今天花了多少钱</label>
              <input id="homeFinanceAmount" className="amount-field" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="金额，例：20" required value={amount} onChange={(e) => setAmount(e.target.value)} />
              <label className="sr-only" htmlFor="homeFinanceDesc">花在哪，可留空</label>
              <input id="homeFinanceDesc" type="text" maxLength={60} autoComplete="off" placeholder="花在哪？留空算吃饭" value={spendDesc} onChange={(e) => setSpendDesc(e.target.value)} />
              <button className="btn btn-primary" type="submit">记一笔</button>
            </form>
            <p className="panel-footnote">默认记到「吃饭」口袋、摊 1 周；要记月卡话费去财务管理。</p>
          </section>

          <div className="quick-link-grid">
            <button className="quick-link" type="button" onClick={() => go('finance')}>
              <span className="quick-link-index">02</span><span className="quick-link-title">财务</span>
              <strong>已花 {formatMoney(weekSpend)} / {WEEKLY_PLAN.total}</strong>
              <span>记下这笔钱去了哪 →</span>
            </button>
            <button className="quick-link" type="button" onClick={() => go('wins')}>
              <span className="quick-link-index">03</span><span className="quick-link-title">成功</span>
              <strong>本周 {weekWins} 条</strong><span>把做成的事留下来 →</span>
            </button>
            <button className="quick-link" type="button" onClick={() => go('sops')}>
              <span className="quick-link-index">04</span><span className="quick-link-title">SOP</span>
              <strong>共 {data.sops.length} 张流程卡</strong><span>重复的事写成流程 →</span>
            </button>
          </div>
        </div>

        <aside className="dashboard-side">
          <section className="review-teaser">
            <p className="eyebrow">WEEKLY REVIEW / 20 MIN</p>
            <h2>本周复盘</h2>
            <p>扫一眼生活留下的痕迹，下周只试一个小调整。</p>
            <div className="progress-line" aria-hidden="true"><span style={{ width: `${reviewDone / REVIEW_STEP_KEYS.length * 100}%` }} /></div>
            <div className="review-teaser-foot">
              <strong>{reviewDone} / {REVIEW_STEP_KEYS.length}</strong>
              <button className="btn btn-secondary" type="button" onClick={() => go('review')}>开始复盘</button>
            </div>
          </section>
          <section className="mini-ledger">
            <p className="eyebrow">WEEK AT A GLANCE</p>
            <dl>
              <div><dt>本周完成的任务</dt><dd>{weekTasksDone} 件</dd></div>
              <div><dt>本周的成功记录</dt><dd>{weekWins} 条</dd></div>
              <div><dt>本周支出</dt><dd>¥{weekSpend.toFixed(2)}</dd></div>
            </dl>
          </section>
          <button className="capture-note" type="button" onClick={() => go('wins')}>
            <span>今天做成了什么？</span><strong>先记一条成功记录 →</strong>
          </button>
        </aside>
      </div>
    </section>
  );
}
