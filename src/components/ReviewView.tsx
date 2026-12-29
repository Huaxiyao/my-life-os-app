import { useEffect, useRef, useState } from 'react';
import { REVIEW_STEP_KEYS, WEEKLY_PLAN } from '../constants';
import {
  addDays, currentWeekBounds, dateKey, formatMoney, lastWeekAdjustment, nowIso, parseDateKey,
  uid, weekBoundsOf, weekFinanceRows, weekFinanceTotal, weeklySeries,
} from '../utils';
import type { AppData, ModuleName, Review } from '../types';
import { WeekSwitch } from './Common';

interface Props {
  data: AppData;
  saveReview: (review: Review) => Promise<Review | null>;
  go: (module: ModuleName) => void;
}

const STEPS = [
  { key: 'finance', title: '对账：看钱花哪了', to: 'finance' as ModuleName, action: '去补流水' },
  { key: 'wins', title: '回看：这周做成了什么', to: 'wins' as ModuleName, action: '去看记录' },
  { key: 'sops', title: '流程：哪件事重复得最别扭', to: 'sops' as ModuleName, action: '去改 SOP' },
];

function blankReview(source: Review | undefined, weekStart: string): Review {
  return source || { id: uid(), weekStart, doneSteps: [], finding: '', adjustment: '', sopPick: '', updatedAt: null };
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
  const isCurrentWeek = weekStart === thisWeek;

  useEffect(() => {
    if (draftWeek.current === weekStart && editedWeek.current === weekStart) return;
    draftWeek.current = weekStart;
    const next = blankReview(data.reviews.find((item) => item.weekStart === weekStart), weekStart);
    draftRef.current = next;
    setDraft(next);
  }, [weekStart, data.reviews]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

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

  const summaries: Record<string, string> = {
    finance: `${weekRows.length} 笔流水 · 共花 ${formatMoney(weekExpense)} · 预算剩 ${formatMoney(WEEKLY_PLAN.total - weekExpense)}`,
    wins: `${winCount} 条做成的事`,
    sops: `${data.sops.length} 张流程卡可挑`,
  };

  const series = weeklySeries(data, weekStart, 8);
  const seriesEmpty = series.every((point) => point.spend === 0 && point.tasksDone === 0 && point.wins === 0);
  const trendRows = [
    { key: 'spend' as const, label: '支出', display: (value: number) => `¥${Math.round(value)}` },
    { key: 'tasksDone' as const, label: '做完任务', display: (value: number) => `${value}` },
    { key: 'wins' as const, label: '做成的事', display: (value: number) => `${value}` },
  ];

  const prevAdjustment = lastWeekAdjustment(data.reviews, weekStart);
  const prevAdjustmentText = prevAdjustment?.adjustment.trim() || '';
  const prevAdjustedSame = Boolean(prevAdjustmentText && draft.adjustment.trim() === prevAdjustmentText);

  return (
    <section className="module-view review-view" aria-label="每周复盘">
      <div className="toolbar-line">
        <WeekSwitch
          label={week.start.slice(5) + ' 那周'}
          startText={week.start.slice(5)}
          endText={week.end.slice(5)}
          isCurrent={isCurrentWeek}
          onPrev={() => goToWeek(dateKey(addDays(parseDateKey(weekStart), -7)))}
          onNext={() => goToWeek(dateKey(addDays(parseDateKey(weekStart), 7)))}
          onBack={() => goToWeek(thisWeek)}
        />
      </div>

      {seriesEmpty ? (
        <p className="blank-line">这八周还没有留下数据，先记几天，图表才会有意义。</p>
      ) : (
        <section className="review-chart" aria-label="最近八周走势">
          <div className="spark-rows">
            {trendRows.map((row) => {
              const max = Math.max(...series.map((point) => point[row.key]), 1);
              const current = series[series.length - 1][row.key];
              return (
                <div className="spark-row" key={row.key}>
                  <span className="spark-label">{row.label}</span>
                  <div className="spark-bars" aria-hidden="true">
                    {series.map((point, index) => (
                      <span
                        key={point.weekStart}
                        className={`spark-bar${index === series.length - 1 ? ' is-current' : ''}`}
                        style={{ height: `${point[row.key] === 0 ? 0 : Math.max(10, (point[row.key] / max) * 100)}%` }}
                        title={`${point.weekStart.slice(5)} 那周：${row.display(point[row.key])}`}
                      />
                    ))}
                  </div>
                  <span className="spark-value">{row.display(current)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="review-steps-block" aria-label="三步回看">
        {STEPS.map((step, i) => {
          const checked = draft.doneSteps.includes(step.key);
          return (
            <div className={`review-step-line${checked ? ' is-done' : ''}`} key={step.key}>
              <button
                type="button"
                className={`step-toggle${checked ? ' is-checked' : ''}`}
                aria-pressed={checked}
                aria-label={`${step.title}：标记已看`}
                onClick={() => void toggleStep(step.key, !checked)}
              >
                {checked ? '✓' : i + 1}
              </button>
              <div className="review-step-copy">
                <h2>{step.title}</h2>
                <p className="quiet-text">{summaries[step.key]}</p>
                {step.key === 'sops' && (
                  <div className="sop-pick-chips" role="group" aria-label="选一张想改的 SOP">
                    {data.sops.map((sop) => (
                      <button
                        type="button"
                        key={sop.id}
                        className={`chip${draft.sopPick === sop.id ? ' is-active' : ''}`}
                        aria-pressed={draft.sopPick === sop.id}
                        onClick={() => void persist(updateDraft({ sopPick: draft.sopPick === sop.id ? '' : sop.id }))}
                      >
                        {sop.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button className="text-btn review-jump" type="button" onClick={() => go(step.to)}>{step.action}</button>
            </div>
          );
        })}
      </section>

      <section className="review-outcome" aria-label="写下下周的调整">
        <div className="review-outcome-main">
          <h2>{isCurrentWeek ? '下周只试一件事' : '那一周写下的结论'}</h2>
          {prevAdjustment && (
            <div className="carry-over-band">
              <div>
                <span className="carry-over-label">这一周本来打算试的</span>
                <p className="carry-over-text">{prevAdjustmentText}</p>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                type="button"
                disabled={prevAdjustedSame}
                onClick={() => queueText({ adjustment: prevAdjustmentText })}
              >
                {prevAdjustedSame ? '已沿用' : '接着试'}
              </button>
            </div>
          )}
          <label className="review-field-label" htmlFor="reviewFinding">回头看，发生了什么？</label>
          <input id="reviewFinding" type="text" maxLength={200} placeholder="一句真发现就够，比如「其实我不是没时间，是回家先躺下了」" value={draft.finding} onChange={(e) => queueText({ finding: e.target.value })} />
          <label className="review-field-label" htmlFor="reviewAdjustment">下周只改这一个小地方</label>
          <input id="reviewAdjustment" type="text" maxLength={200} placeholder="具体到不用想怎么做，比如「进门先把手机放进厨房充电」" value={draft.adjustment} onChange={(e) => queueText({ adjustment: e.target.value })} />
          <p className="save-state" role="status">{draft.updatedAt ? '已自动保存' : '写完会自动保存，下周一在今日总览里提醒你'}</p>
        </div>
      </section>
    </section>
  );
}
