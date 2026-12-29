import { useEffect, useRef, useState } from 'react';
import { REVIEW_STEP_KEYS, WEEKLY_PLAN } from '../constants';
import {
  addDays, currentWeekBounds, dateKey, fmtDate, fmtShort, formatDateTimeShort, formatMoney,
  getWeekNumber, lastWeekAdjustment, nowIso, parseDateKey, uid, weekBoundsOf, weekFinanceRows, weekFinanceTotal, weeklySeries,
} from '../utils';
import type { AppData, ModuleName, Review } from '../types';

interface Props {
  data: AppData;
  saveReview: (review: Review) => Promise<Review | null>;
  go: (module: ModuleName) => void;
}

const STEPS = [
  { key: 'finance', index: '01', title: '财务补漏', link: '去补本周流水 →', to: 'finance' as ModuleName },
  { key: 'wins', index: '02', title: '成功回看', link: '去回看成功记录 →', to: 'wins' as ModuleName },
  { key: 'sops', index: '03', title: '改一条 SOP', link: '去整理 SOP →', to: 'sops' as ModuleName },
];

function blankReview(source: Review | undefined, weekStart: string): Review {
  return source || {
    id: uid(), weekStart, doneSteps: [], finding: '', adjustment: '', sopPick: '', updatedAt: null,
  };
}

export default function ReviewView({ data, saveReview, go }: Props) {
  const thisWeek = currentWeekBounds().start;
  const [weekStart, setWeekStart] = useState(thisWeek);
  const timer = useRef<number | undefined>(undefined);
  const [draft, setDraft] = useState<Review>(() => blankReview(data.reviews.find((item) => item.weekStart === thisWeek), thisWeek));
  const draftRef = useRef(draft);
  const draftWeek = useRef(thisWeek);
  const editedWeek = useRef<string | null>(null);

  const week = weekBoundsOf(weekStart);
  const saved = data.reviews.find((item) => item.weekStart === weekStart);
  const isCurrentWeek = weekStart === thisWeek;

  useEffect(() => {
    if (draftWeek.current === weekStart && editedWeek.current === weekStart) return;
    draftWeek.current = weekStart;
    const next = blankReview(data.reviews.find((item) => item.weekStart === weekStart), weekStart);
    draftRef.current = next;
    setDraft(next);
  }, [weekStart, data.reviews]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const done = draft.doneSteps.length;
  const percent = Math.round(done / REVIEW_STEP_KEYS.length * 100);

  function updateDraft(changes: Partial<Review>): Review {
    editedWeek.current = weekStart;
    const next = { ...draftRef.current, ...changes, updatedAt: nowIso() };
    draftRef.current = next;
    setDraft(next);
    return next;
  }

  async function persist(next: Review): Promise<void> {
    await saveReview(next);
  }

  async function toggleStep(key: string, checked: boolean) {
    const current = draftRef.current;
    const doneSteps = checked
      ? Array.from(new Set([...current.doneSteps, key]))
      : current.doneSteps.filter((item) => item !== key);
    await persist(updateDraft({ doneSteps }));
  }

  function queueText(changes: Partial<Review>) {
    updateDraft(changes);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void persist(draftRef.current), 300);
  }

  async function changeSopPick(value: string) {
    await persist(updateDraft({ sopPick: value }));
  }

  function goToWeek(next: string) {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
      void persist(draftRef.current);
    }
    setWeekStart(next);
  }

  const weekRows = weekFinanceRows(data.finance, week.start);
  const weekExpense = weekFinanceTotal(data.finance, week.start);
  const winCount = data.wins.filter((win) => win.happenedOn >= week.start && win.happenedOn <= week.end).length;
  const sopCount = data.sops.filter((sop) => fmtDate(sop.createdAt) <= week.end).length;

  const series = weeklySeries(data, weekStart, 8);
  const seriesEmpty = series.every((point) => point.spend === 0 && point.tasksDone === 0 && point.wins === 0);
  const trendRows = [
    { key: 'spend' as const, label: '支出', display: (value: number) => formatMoney(value) },
    { key: 'tasksDone' as const, label: '完成任务', display: (value: number) => `${value} 件` },
    { key: 'wins' as const, label: '成功记录', display: (value: number) => `${value} 条` },
  ];

  const summaries: Record<string, string> = {
    finance: `本周 ${weekRows.length} 笔 · 支出 ${formatMoney(weekExpense)} · 剩 ${formatMoney(WEEKLY_PLAN.total - weekExpense)}`,
    wins: `本周 ${winCount} 条成功记录`,
    sops: `截至该周共 ${sopCount} 张流程卡`,
  };

  const prevAdjustment = lastWeekAdjustment(data.reviews, weekStart);
  const prevAdjustmentText = prevAdjustment?.adjustment.trim() || '';
  const prevAdjustedSame = Boolean(prevAdjustmentText && draft.adjustment.trim() === prevAdjustmentText);

  return (
    <section className="module-view" aria-label="每周复盘">
      <div className="review-hero">
        <div>
          <p className="eyebrow">WEEK OF {fmtShort(week.start)} — {fmtShort(week.end)} / 第 {getWeekNumber(parseDateKey(week.start))} 周</p>
          <h2>一周只往前拧一格。</h2>
          <p>扫一眼生活留下的痕迹，最后只带走一个下周要用的小调整。</p>
        </div>
        <div className="review-dial" style={{ '--review-progress': percent } as React.CSSProperties}>
          <strong>{percent}</strong><span>%</span><small>本周复盘</small>
        </div>
      </div>

      <div className="review-week">
        <span className="week-picker-label">{isCurrentWeek ? '本周复盘' : '历史周复盘'}</span>
        <div className="week-picker-row">
          <button className="week-btn" type="button" aria-label="看上一周" onClick={() => goToWeek(dateKey(addDays(parseDateKey(weekStart), -7)))}>‹</button>
          <strong>{fmtShort(week.start)} ~ {fmtShort(week.end)}</strong>
          <button className="week-btn" type="button" aria-label="看下一周" disabled={isCurrentWeek} onClick={() => goToWeek(dateKey(addDays(parseDateKey(weekStart), 7)))}>›</button>
        </div>
        {!isCurrentWeek && <button className="text-btn week-back" type="button" onClick={() => goToWeek(thisWeek)}>回到本周</button>}
        <p className="review-week-note">往回翻能找回上周留下的发现；往前的周还没到，不能填。</p>
      </div>

      <section className="review-trend" aria-label="最近八周走势">
        <div className="trend-head">
          <div>
            <p className="eyebrow">TREND / 走势</p>
            <h3>最近 8 周</h3>
          </div>
          <span className="trend-range">{fmtShort(series[0].weekStart)} — {fmtShort(series[series.length - 1].weekStart)}</span>
        </div>
        {seriesEmpty ? (
          <p className="trend-empty">这几周还没有留下痕迹。从这周开始记，下周就能看到第一段走势。</p>
        ) : (
          <div className="trend-rows">
            {trendRows.map((row) => {
              const max = Math.max(...series.map((point) => point[row.key]), 1);
              const current = series[series.length - 1][row.key];
              return (
                <div className="trend-row" key={row.key}>
                  <span className="trend-label">{row.label}</span>
                  <div className="trend-bars" aria-hidden="true">
                    {series.map((point, index) => (
                      <span
                        key={point.weekStart}
                        className={`trend-bar${index === series.length - 1 ? ' is-current' : ''}`}
                        style={{ height: `${Math.max(6, Math.round(point[row.key] / max * 100))}%` }}
                        title={`${fmtShort(point.weekStart)} · ${row.display(point[row.key])}`}
                      />
                    ))}
                  </div>
                  <span className="trend-value">{row.display(current)}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="progress-line review-progress" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>

      <div className="review-steps">
        {STEPS.map((step) => (
          <article className="review-step" key={step.key}>
            <div className="review-step-head">
              <span className="review-index">{step.index}</span>
              <div><h3>{step.title}</h3><p>{summaries[step.key]}</p></div>
              <label className="review-check">
                <input type="checkbox" data-review-step={step.key} checked={draft.doneSteps.includes(step.key)} onChange={(e) => void toggleStep(step.key, e.target.checked)} />
                完成
              </label>
            </div>
            <div className="review-step-body">
              {step.key === 'finance' && <p className="review-copy">把遗漏的流水补齐，不对自己作评价。</p>}
              {step.key === 'wins' && <p className="review-copy">扫一遍本周做成的事；挑三条最打动自己的标星。</p>}
              {step.key === 'sops' && (
                <>
                  <label htmlFor="reviewSopPick">下次想改哪一条？</label>
                  <select id="reviewSopPick" value={draft.sopPick || ''} onChange={(e) => void changeSopPick(e.target.value)}>
                    <option value="">先不选</option>
                    {data.sops.map((sop) => <option key={sop.id} value={sop.id}>{sop.name} · v{sop.version}</option>)}
                  </select>
                </>
              )}
              <button className="text-btn review-link" type="button" onClick={() => go(step.to)}>{step.link}</button>
              {step.key === 'sops' && <button className="text-btn review-link" type="button" onClick={() => go('tasks')}>去排下周任务 →</button>}
            </div>
          </article>
        ))}
      </div>

      <section className="review-conclusion">
        <p className="eyebrow">THE ONLY OUTPUT / 唯一产出</p>
        {prevAdjustment && (
          <div className="prev-adjustment">
            <div>
              <span className="prev-adjustment-label">这一周本来要试的调整（{fmtShort(prevAdjustment.weekStart)} 那周复盘写的）</span>
              <p>{prevAdjustmentText}</p>
            </div>
            <button
              className="btn btn-ghost"
              type="button"
              disabled={prevAdjustedSame}
              onClick={() => queueText({ adjustment: prevAdjustmentText })}
            >
              {prevAdjustedSame ? '本周已沿用' : '下周接着试这个'}
            </button>
          </div>
        )}
        <label htmlFor="reviewFinding">这一周你发现了什么？</label>
        <input id="reviewFinding" type="text" maxLength={200} placeholder="例：真正拖慢我的不是任务量，是开始前那十分钟" value={draft.finding} onChange={(e) => queueText({ finding: e.target.value })} />
        <label htmlFor="reviewAdjustment">下周只试一个小调整</label>
        <input id="reviewAdjustment" type="text" maxLength={200} placeholder="例：晚上 23:30 前把手机放到书桌上充电" value={draft.adjustment} onChange={(e) => queueText({ adjustment: e.target.value })} />
        <p id="reviewUpdated" className="review-updated">{saved?.updatedAt ? `已自动保存 · ${formatDateTimeShort(saved.updatedAt)}` : '改动会自动保存在本地。'}</p>
      </section>
    </section>
  );
}
