import { POCKETS, WEEKDAYS } from './constants';
import type { Finance, WeekBounds } from './types';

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

export function weekdayName(value: string): string {
  return WEEKDAYS[parseDateKey(value.slice(0, 10)).getDay()];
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

export interface WeekSpend {
  weekStart: string;
  spend: number;
}

// 以 endWeekStart 为最后一个点，往前取 count 周，用于财务页的 8 周支出柱状图
export function weeklySpend(finance: Finance[], endWeekStart: string, count = 8): WeekSpend[] {
  const points: WeekSpend[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = dateKey(addDays(parseDateKey(endWeekStart), -7 * i));
    points.push({ weekStart: start, spend: weekFinanceTotal(finance, start) });
  }
  return points;
}

export function weekFinanceRows(finance: Finance[], weekStart: string): Finance[] {
  const bounds = weekBoundsOf(weekStart);
  return finance
    .filter((entry) => entry.date >= bounds.start && entry.date <= bounds.end)
    .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
}
