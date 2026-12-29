import { useState } from 'react';
import { POCKETS, WEEKLY_PLAN } from '../constants';
import {
  addDays, classifyFinance, currentWeekBounds, dateKey, financeTrendSummary, fmtShort, formatMoney,
  getWeekNumber, nowIso, parseDateKey, todayStr, uid, weekBoundsOf, weekFinanceRows,
  weekFinanceTotal, weekStartKey, weeklySeries,
} from '../utils';
import type { AppData, Collection, Finance } from '../types';

interface Props {
  data: AppData;
  notify: (message: string) => void;
  add: <T,>(collection: Collection, item: unknown) => Promise<T | null>;
  patch: <T,>(collection: Collection, id: string, changes: unknown) => Promise<T | null>;
  remove: (collection: Collection, id: string) => Promise<boolean>;
}

export default function FinanceView({ data, notify, add, patch, remove }: Props) {
  const thisWeek = currentWeekBounds().start;
  const [weekStart, setWeekStart] = useState(thisWeek);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [pocket, setPocket] = useState('auto');
  const [covers, setCovers] = useState('1');
  const [date, setDate] = useState(todayStr());

  const activeWeek = weekStart > thisWeek ? thisWeek : weekStart;
  const bounds = weekBoundsOf(activeWeek);
  const rows = weekFinanceRows(data.finance, activeWeek);
  const spent = weekFinanceTotal(data.finance, activeWeek);
  const remaining = WEEKLY_PLAN.total - spent;
  const isCurrentWeek = activeWeek === thisWeek;

  const spentByPocket: Record<string, number> = {};
  data.finance.forEach((entry) => {
    const weekIndex = Math.round(
      (parseDateKey(activeWeek).getTime() - parseDateKey(weekStartKey(entry.date)).getTime()) / (86400000 * 7),
    );
    if (weekIndex >= 0 && weekIndex < (entry.covers || 1)) {
      spentByPocket[entry.pocket] = (spentByPocket[entry.pocket] || 0) + entry.amount / (entry.covers || 1);
    }
  });

  const trend = weeklySeries(data, activeWeek, 8);
  const trendEmpty = trend.every((point) => point.spend === 0);
  const trendMax = Math.max(...trend.map((point) => point.spend), 1);
  const trendSummary = financeTrendSummary(trend, WEEKLY_PLAN.total);

  const chosenPocket = pocket === 'auto' ? (description ? classifyFinance(description) : '') : pocket;
  const hint = pocket !== 'auto'
    ? `手动口袋：${pocket}。保存后仍可在流水里改。`
    : description
      ? `系统判断：${chosenPocket}。口袋留着「自动判断」就会按描述归类。`
      : '系统会按描述自动判断口袋；拿不准就留在「自动判断」，默认进自由花。';

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!description.trim()) return notify('写一句这笔钱花在哪');
    if (!Number.isFinite(value) || value <= 0) return notify('金额需要大于 0');
    const finalPocket = pocket === 'auto' ? classifyFinance(description) : pocket;
    const finalCovers = Math.max(1, Math.round(Number(covers) || 1));
    const saved = await add('finance', {
      id: uid(), date, amount: value, pocket: finalPocket, covers: finalCovers,
      auto: pocket === 'auto', description: description.trim(), createdAt: nowIso(),
    });
    if (!saved) return;
    const targetWeek = weekStartKey(date);
    setWeekStart(targetWeek);
    if (targetWeek > thisWeek) {
      notify(`记下了：${formatMoney(value)} · ${finalPocket}，但 ${fmtShort(date)} 在未来的一周，当前回看看不到它`);
      return;
    }
    setDescription('');
    setAmount('');
    setPocket('auto');
    setCovers('1');
    notify(`记下了：${formatMoney(value)} · ${finalPocket}${finalCovers > 1 ? ` · 摊 ${finalCovers} 周` : ''}`);
  }

  async function changePocket(entry: Finance, next: string) {
    const saved = await patch('finance', entry.id, { pocket: next, auto: false });
    if (!saved) return;
    notify(`已改到「${next}」口袋`);
  }

  async function removeEntry(entry: Finance) {
    if (!window.confirm(`删除「${entry.description}」这笔流水？`)) return;
    if (!await remove('finance', entry.id)) return;
    notify('已删除这笔流水');
  }

  return (
    <section className="module-view" aria-label="财务管理">
      <div className="finance-summary">
        <div className="money-stat">
          <span>本周生活费</span><strong>{formatMoney(WEEKLY_PLAN.total)}</strong>
        </div>
        <div className="money-stat">
          <span>本周已花</span><strong>{formatMoney(spent)}</strong>
        </div>
        <div className={`money-stat accent${remaining < 0 ? ' is-over' : ''}`} id="financeRemainCell">
          <span>还剩</span><strong>{formatMoney(remaining)}</strong>
        </div>
        <div className="week-picker">
          <span className="week-picker-label">{isCurrentWeek ? '本周' : `第 ${getWeekNumber(parseDateKey(bounds.start))} 周`}</span>
          <div className="week-picker-row">
            <button className="week-btn" type="button" aria-label="看上一周" onClick={() => setWeekStart(dateKey(addDays(parseDateKey(activeWeek), -7)))}>‹</button>
            <strong>{fmtShort(bounds.start)} ~ {fmtShort(bounds.end)}</strong>
            <button className="week-btn" type="button" aria-label="看下一周" disabled={isCurrentWeek} onClick={() => setWeekStart(dateKey(addDays(parseDateKey(activeWeek), 7)))}>›</button>
          </div>
          {!isCurrentWeek && <button className="text-btn week-back" type="button" onClick={() => setWeekStart(thisWeek)}>回到本周</button>}
        </div>
      </div>

      <form className="capture-panel finance-capture" onSubmit={save}>
        <div className="capture-main">
          <label className="field-label" htmlFor="financeDesc">这笔钱花在哪</label>
          <input id="financeDesc" type="text" maxLength={120} autoComplete="off" placeholder="例：25 午饭食堂 / 15 月卡 / 50 存起来" required value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="capture-details finance-details">
          <label className="inline-field amount-field" htmlFor="financeAmount">金额
            <input id="financeAmount" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="inline-field" htmlFor="financePocket">口袋
            <select id="financePocket" value={pocket} onChange={(e) => setPocket(e.target.value)}>
              <option value="auto">自动判断</option>
              {POCKETS.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="inline-field" htmlFor="financeCovers">摊几周
            <select id="financeCovers" value={covers} onChange={(e) => setCovers(e.target.value)}>
              <option value="1">1 周</option><option value="4">4 周</option>
            </select>
          </label>
          <label className="inline-field" htmlFor="financeDate">日期
            <input id="financeDate" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button className="btn btn-primary" type="submit">记一笔</button>
        </div>
        <p className="form-hint">{hint}</p>
        <p className="form-hint">月卡、话费那种一次付整月的，选「4 周」：钱按当天记一笔，口袋按每周 15 / 25 摊开。</p>
      </form>

      <div className="finance-grid">
        <section className="paper-panel category-panel">
          <div className="panel-heading compact-heading">
            <div><p className="eyebrow">POCKETS / 六格</p><h2>每个口袋还剩多少</h2></div>
          </div>
          <div className="category-breakdown">
            {WEEKLY_PLAN.pockets.map((item) => {
              const used = spentByPocket[item.name] || 0;
              const left = item.amount - used;
              return (
                <div className={`breakdown-row${left < 0 ? ' is-over' : ''}`} key={item.name}>
                  <div className="breakdown-top">
                    <span>{item.name}{item.note && <small className="pocket-note">{item.note}</small>}</span>
                    <strong>{formatMoney(used)}</strong>
                  </div>
                  <div className="breakdown-bar"><span style={{ width: `${Math.min(100, used / item.amount * 100)}%` }} /></div>
                  <p className="pocket-left">预算 {formatMoney(item.amount)} · {left < 0 ? `超 ${formatMoney(-left)}` : `剩 ${formatMoney(left)}`}</p>
                </div>
              );
            })}
          </div>
          <p className="panel-footnote">储蓄和基金也算进「已花」：钱没消失，只是换了个地方放。</p>
        </section>

        <section className="paper-panel finance-list-panel">
          <div className="panel-heading compact-heading">
            <div><p className="eyebrow">SPENDING LOG</p><h2>本周流水</h2></div>
            <span className="panel-count">{rows.length} 笔</span>
          </div>
          <div className="finance-list">
            {rows.map((entry) => (
              <article className="finance-row" key={entry.id}>
                <span className="finance-date">{fmtShort(entry.date)}</span>
                <div className="finance-copy">
                  <p className="finance-desc">{entry.description}</p>
                  <div className="finance-cat">口袋{' '}
                    <select aria-label={`修改「${entry.description}」的口袋`} value={entry.pocket} onChange={(e) => void changePocket(entry, e.target.value)}>
                      {POCKETS.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                    {entry.covers > 1 && <span className="finance-tag">摊 {entry.covers} 周 · 每周 {formatMoney(entry.amount / entry.covers)}</span>}
                  </div>
                </div>
                <span className="finance-amount">−{formatMoney(entry.amount).replace('¥', '¥ ')}</span>
                <div><button className="text-btn danger" type="button" onClick={() => void removeEntry(entry)}>删除</button></div>
              </article>
            ))}
          </div>
          {rows.length === 0 && (
            <div className="inline-empty">
              {spent > 0
                ? '这一周没有新流水；月卡、话费这类按摊分还在算，已花里已经含着。'
                : '这一周还没有流水。先记一笔，周末复盘才看得清。'}
            </div>
          )}
        </section>
      </div>

      <section className="paper-panel finance-trend" aria-label="最近八周支出">
        <div className="trend-head">
          <div>
            <p className="eyebrow">TREND / 走势</p>
            <h2>最近 8 周支出</h2>
          </div>
          <span className="trend-range">{fmtShort(trend[0].weekStart)} — {fmtShort(trend[trend.length - 1].weekStart)}</span>
        </div>
        {trendEmpty ? (
          <p className="trend-empty">这几周还没有流水。从这周开始记，下周就能看到第一根柱子。</p>
        ) : (
          <>
            <div className="finance-trend-bars" role="group" aria-label="每周支出，点一根柱子切到那一周">
              {trend.map((point) => {
                const over = point.spend > WEEKLY_PLAN.total;
                return (
                  <button
                    key={point.weekStart}
                    type="button"
                    className={`finance-trend-bar${point.weekStart === activeWeek ? ' is-current' : ''}${over ? ' is-over' : ''}`}
                    onClick={() => setWeekStart(point.weekStart)}
                    title={`${fmtShort(point.weekStart)} 那周 · 支出 ${formatMoney(point.spend)} · ${over ? `超 ${formatMoney(point.spend - WEEKLY_PLAN.total)}` : `剩 ${formatMoney(WEEKLY_PLAN.total - point.spend)}`}`}
                    aria-label={`切到 ${fmtShort(point.weekStart)} 那周，支出 ${formatMoney(point.spend)}`}
                  >
                    <span className="finance-trend-track">
                      <span className="finance-trend-fill" style={{ height: `${Math.max(6, Math.round(point.spend / trendMax * 100))}%` }} />
                    </span>
                    <span className="finance-trend-week">{fmtShort(point.weekStart)}</span>
                  </button>
                );
              })}
            </div>
            {trendSummary && (
              <p className="finance-trend-foot">
                8 周平均每周 {formatMoney(trendSummary.average)}
                {trendSummary.peak.spend > 0 && <> · 最高 {fmtShort(trendSummary.peak.weekStart)} 那周 {formatMoney(trendSummary.peak.spend)}</>}
                {' '}· {trendSummary.overCount === 0 ? `没有一周超过 ${formatMoney(WEEKLY_PLAN.total)} 预算` : `${trendSummary.overCount} 周超过 ${formatMoney(WEEKLY_PLAN.total)} 预算`}
              </p>
            )}
          </>
        )}
      </section>
    </section>
  );
}
