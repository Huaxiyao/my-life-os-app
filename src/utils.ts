import { POCKETS, WEEKDAYS } from './constants';
import type { Finance, Review, Task, WeekBounds, Win } from './types';

export const todayStr = () => dateKey(new Date());

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseDateKey(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function fmtShort(value: string): string {
  if (!value) return '—';
  const date = value.includes('T') ? new Date(value) : parseDateKey(value.slice(0, 10));
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function fmtDate(value: string): string {
  const raw = value || '';
  if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) return '';
  if (raw.length <= 10) return raw.slice(0, 10);
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw.slice(0, 10) : dateKey(date);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function uid(): string {
  return crypto.randomUUID();
}

export function formatMoney(value: number): string {
  const number = Number(value) || 0;
  return (number < 0 ? '-¥' : '¥') + Math.abs(number).toFixed(2);
}

export function weekStartKey(value: string): string {
  const date = value ? parseDateKey(value.slice(0, 10)) : new Date();
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return dateKey(monday);
}

export function weekBoundsOf(startKey: string): WeekBounds {
  const startDate = parseDateKey(startKey);
  return { start: startKey, end: dateKey(addDays(startDate, 6)), startDate };
}

export function currentWeekBounds(): WeekBounds {
  return weekBoundsOf(weekStartKey(todayStr()));
}

export function getWeekNumber(date: Date): number {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil((((target.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

export const isThisWeek = (value: string) => {
  const week = currentWeekBounds();
  const day = fmtDate(value);
  return Boolean(day && day >= week.start && day <= week.end);
};

export function weekdayName(value: string): string {
  return WEEKDAYS[parseDateKey(value.slice(0, 10)).getDay()];
}

export function formatDateTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function classifyFinance(description: string): string {
  const text = description.toLowerCase();
  const rules = [
    { pocket: '月卡', words: ['月卡', '鸣潮', '异环', '二游', '会员', '订阅', '包月'] },
    { pocket: '话费', words: ['话费', '流量', '手机卡', '话费充值'] },
    { pocket: '储蓄', words: ['储蓄', '存钱', '存款', '存下', '存起来', '存进', '存点'] },
    { pocket: '基金', words: ['基金', '宽基', '指数', '定投', '理财'] },
    { pocket: '吃饭', words: ['饭', '食堂', '外卖', '早餐', '午餐', '晚餐', '吃', '奶茶', '咖啡', '零食', '水果', '矿泉水', '买水'] },
  ];
  const hit = rules.find((rule) => rule.words.some((word) => text.includes(word)));
  return hit ? hit.pocket : POCKETS[1];
}

export function entryWeekShare(entry: Finance, weekStart: string): number {
  const covers = entry.covers || 1;
  const weeks = Math.round(
    (parseDateKey(weekStart).getTime() - parseDateKey(weekStartKey(entry.date)).getTime()) / (86400000 * 7),
  );
  return weeks >= 0 && weeks < covers ? entry.amount / covers : 0;
}

export function weekFinanceTotal(finance: Finance[], weekStart: string): number {
  return finance.reduce((sum, entry) => sum + entryWeekShare(entry, weekStart), 0);
}

export interface WeekPoint {
  weekStart: string;
  spend: number;
  tasksDone: number;
  wins: number;
}

// 以 endWeekStart 为最后一个点，往前取 count 周，用于复盘页的走势图
export function weeklySeries(
  data: { finance: Finance[]; tasks: Task[]; wins: Win[] },
  endWeekStart: string,
  count = 8,
): WeekPoint[] {
  const points: WeekPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = dateKey(addDays(parseDateKey(endWeekStart), -7 * i));
    const end = dateKey(addDays(parseDateKey(start), 6));
    points.push({
      weekStart: start,
      spend: weekFinanceTotal(data.finance, start),
      tasksDone: data.tasks.filter((task) => {
        const day = fmtDate(task.completedAt || '');
        return Boolean(day) && day >= start && day <= end;
      }).length,
      wins: data.wins.filter((win) => win.happenedOn >= start && win.happenedOn <= end).length,
    });
  }
  return points;
}

export interface FinanceTrendSummary {
  average: number;
  peak: WeekPoint;
  overCount: number;
}

// 财务页走势面板的页脚：周均、最高的一周、超过预算的周数
export function financeTrendSummary(series: WeekPoint[], budget: number): FinanceTrendSummary | null {
  if (!series.length) return null;
  const peak = series.reduce((best, point) => (point.spend > best.spend ? point : best));
  const total = series.reduce((sum, point) => sum + point.spend, 0);
  return {
    average: total / series.length,
    peak,
    overCount: series.filter((point) => point.spend > budget).length,
  };
}

// 复盘写的「下周调整」归下一周用：只取紧挨着的上一周，空白或更早的周都不算
export function lastWeekAdjustment(reviews: Review[], weekStart: string): Review | null {
  const prevStart = dateKey(addDays(parseDateKey(weekStart), -7));
  const found = reviews.find((item) => item.weekStart === prevStart && item.adjustment.trim());
  return found || null;
}

export function weekFinanceRows(finance: Finance[], weekStart: string): Finance[] {
  const bounds = weekBoundsOf(weekStart);
  return finance
    .filter((entry) => entry.date >= bounds.start && entry.date <= bounds.end)
    .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(b.createdAt)));
}
