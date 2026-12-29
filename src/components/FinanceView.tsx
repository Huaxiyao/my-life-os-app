import { useState } from 'react';
import { POCKETS, WEEKLY_PLAN } from '../constants';
import {
  addDays, classifyFinance, currentWeekBounds, dateKey, fmtShort, formatMoney,
  nowIso, parseDateKey, todayStr, uid, weekBoundsOf, weekFinanceRows, weekFinanceTotal, weekStartKey, weeklySeries,
} from '../utils';
import type { AppData, Collection, Finance } from '../types';
import { WeekSwitch } from './Common';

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
  POCKETS.forEach((name) => { spentByPocket[name] = 0; });
  data.finance.forEach((entry) => {
    const diffWeeks = Math.round(
      (parseDateKey(activeWeek).getTime() - parseDateKey(weekStartKey(entry.date)).getTime()) / (86400000 * 7),
    );
    const c = entry.covers || 1;
    if (diffWeeks >= 0 && diffWeeks < c) {
      spentByPocket[entry.pocket] = (spentByPocket[entry.pocket] || 0) + entry.amount / c;
    }
  });

  const trend = weeklySeries(data, activeWeek, 8);
  const trendEmpty = trend.every((point) => point.spend === 0);
  const trendMax = Math.max(...trend.map((point) => point.spend), WEEKLY_PLAN.total);

  const autoPocket = description.trim() ? classifyFinance(description) : '';
  const activePocket = pocket === 'auto' ? autoPocket : pocket;
  const isFixedPocket = activePocket === '月卡' || activePocket === '话费';

  function selectPocketVisual(name: string) {
    setPocket((prev) => (prev === name ? 'auto' : name));
  }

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
      notify(`记下了：${formatMoney(value)} · ${finalPocket}，在 ${fmtShort(date)} 那一周`);
      setDescription('');
      setAmount('');
      return;
    }
    setDescription('');
    setAmount('');
    setPocket('auto');
    setCovers('1');
    notify(`记下了：${formatMoney(value)} · ${finalPocket}`);
  }

  async function changePocket(entry: Finance, next: string) {
    await patch('finance', entry.id, { pocket: next, auto: false });
  }

  async function removeEntry(entry: Finance) {
    if (!window.confirm(`删除「${entry.description}」这笔流水？`)) return;
    await remove('finance', entry.id);
  }

  return (
    <section className="module-view" aria-label="财务管理">
      <div className="toolbar-line">
        <WeekSwitch
          label="那一周"
          startText={fmtShort(bounds.start)}
          endText={fmtShort(bounds.end)}
          isCurrent={isCurrentWeek}
          onPrev={() => setWeekStart(dateKey(addDays(parseDateKey(activeWeek), -7)))}
          onNext={() => setWeekStart(dateKey(addDays(parseDateKey(activeWeek), 7)))}
          onBack={() => setWeekStart(thisWeek)}
        />
      </div>

      <div className="finance-overview">
        <div className={`finance-hero${remaining < 0 ? ' is-over' : ''}`}>
          <span className="finance-hero-label">{isCurrentWeek ? '本周生活费还剩' : '那一周剩下'}</span>
          <strong className="finance-hero-number">{formatMoney(remaining)}</strong>
          <div className="finance-hero-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, Math.max(0, (spent / WEEKLY_PLAN.total) * 100))}%` }} />
          </div>
          <span className="quiet-text">已花 {formatMoney(spent)} / {WEEKLY_PLAN.total}</span>
        </div>

        <form className="finance-compose" onSubmit={save}>
          <label className="sr-only" htmlFor="financeDesc">这笔钱花在哪</label>
          <input id="financeDesc" type="text" maxLength={120} autoComplete="off" placeholder="花在哪了？比如：25 午饭食堂、60 鸣潮月卡" required value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="finance-compose-row">
            <label className="sr-only" htmlFor="financeAmount">金额</label>
            <input id="financeAmount" className="amount-input" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="金额" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <div className="segmented compact" role="group" aria-label="摊几周">
              <button type="button" className={covers === '1' ? 'active' : ''} onClick={() => setCovers('1')}>记一周</button>
              <button type="button" className={covers === '4' ? 'active' : ''} title="月卡、话费这种一次付整月的，按 4 周摊进口袋" onClick={() => setCovers('4')}>摊 4 周</button>
            </div>
            <input id="financeDate" aria-label="付款日期" className="date-inline" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            <button className="btn btn-primary" type="submit">记下</button>
          </div>
          <p className="compose-note">
            {activePocket
              ? <>将记到 <strong>{activePocket}</strong>{isFixedPocket && covers === '1' ? '（月付的可以点「摊 4 周」）' : ''}{pocket !== 'auto' && <button type="button" className="text-btn link-inline" onClick={() => setPocket('auto')}>改回自动</button>}</>
              : '点下面六个口袋之一可指定口袋；不点则按描述自动分。'}
          </p>
        </form>
      </div>

      <div className="pocket-grid" role="group" aria-label="六个口袋，点击指定记账口袋">
        {WEEKLY_PLAN.pockets.map((item) => {
          const used = spentByPocket[item.name] || 0;
          const ratio = Math.min(1, Math.max(0, used / item.amount));
          const left = item.amount - used;
          const selected = pocket === item.name;
          const previewed = pocket === 'auto' && autoPocket === item.name;
          return (
            <button
              type="button"
              key={item.name}
              className={`pocket-tank${selected ? ' is-selected' : ''}${previewed ? ' is-preview' : ''}${left < 0 ? ' is-over' : ''}`}
              onClick={() => selectPocketVisual(item.name)}
              aria-pressed={selected}
            >
              <span className="pocket-tank-visual" aria-hidden="true">
                <span className="pocket-tank-fill" style={{ height: `${Math.max(ratio * 100, used > 0 ? 6 : 0)}%` }} />
              </span>
              <span className="pocket-tank-name">{item.name}</span>
              <span className={`pocket-tank-left${left < 0 ? ' tag-danger' : ''}`}>
                {left < 0 ? `超 ${formatMoney(-left).replace('¥', '')}` : `剩 ${formatMoney(left).replace('¥', '')}`}
              </span>
              <span className="pocket-tank-budget">/{item.amount}</span>
            </button>
          );
        })}
      </div>

      <section className="section-block" aria-label="本周流水">
        <div className="section-line">
          <h2>这一周的流水</h2>
          {rows.length > 0 && <span className="quiet-text">{rows.length} 笔</span>}
        </div>
        <div className="plain-list">
          {rows.map((entry) => (
            <div className="ledger-line" key={entry.id}>
              <span className="ledger-date">{fmtShort(entry.date)}</span>
              <p className="ledger-desc">
                {entry.description}
                {entry.covers > 1 && <span className="quiet-inline"> · 摊{entry.covers}周，每周{formatMoney(entry.amount / entry.covers)}</span>}
              </p>
              <select className="pocket-inline-select" aria-label={`修改「${entry.description}」的口袋`} value={entry.pocket} onChange={(e) => void changePocket(entry, e.target.value)}>
                {POCKETS.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              <span className="ledger-amount">{formatMoney(entry.amount)}</span>
              <button className="icon-text-btn danger subtle" type="button" aria-label={`删除「${entry.description}」`} onClick={() => void removeEntry(entry)}>×</button>
            </div>
          ))}
        </div>
        {rows.length === 0 && (
          <p className="blank-line">{spent > 0 ? '这一周没有新流水，但之前记的月卡话费还在按周摊进来。' : '这一周还没记过钱。花第一笔的时候随手写一句就行。'}</p>
        )}
      </section>

      <section className="section-block finance-chart" aria-label="最近八周支出">
        <div className="section-line">
          <h2>最近 8 周</h2>
          <span className="quiet-text">虚线是每周 {WEEKLY_PLAN.total} 预算</span>
        </div>
        {trendEmpty ? (
          <p className="blank-line">这八周还没有支出记录。</p>
        ) : (
          <div className="bar-chart">
            <div className="bar-budget-line" style={{ bottom: `calc(28px + ${(WEEKLY_PLAN.total / trendMax) * 96}px)` }}>
              <span>500</span>
            </div>
            <div className="bar-columns" role="group" aria-label="每周支出，点一根柱子切到那一周">
              {trend.map((point) => {
                const over = point.spend > WEEKLY_PLAN.total;
                return (
                  <button
                    key={point.weekStart}
                    type="button"
                    className={`bar-col${point.weekStart === activeWeek ? ' is-current' : ''}${over ? ' is-over' : ''}`}
                    onClick={() => setWeekStart(point.weekStart)}
                    title={`${fmtShort(point.weekStart)} 那周 · ${formatMoney(point.spend)}`}
                    aria-label={`${fmtShort(point.weekStart)} 那周，支出 ${formatMoney(point.spend)}`}
                  >
                    <span className="bar-col-track">
                      <span className="bar-col-fill" style={{ height: `${Math.max(4, (point.spend / trendMax) * 96)}px` }} />
                    </span>
                    <span className="bar-col-label">{fmtShort(point.weekStart)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </section>
  );
}
