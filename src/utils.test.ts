import { describe, expect, it, vi } from 'vitest';
import {
  classifyFinance, entryWeekShare, fmtDate, fmtShort, formatMoney,
  weekBoundsOf, weekFinanceRows, weekFinanceTotal, weekStartKey, weeklySeries,
} from './utils';
import type { Finance, Task, Win } from './types';

// 断言依赖本地时区，固定成东八区，结果才稳定
vi.stubEnv('TZ', 'Asia/Shanghai');

const entry = (over: Partial<Finance> = {}): Finance => ({
  id: 'f1', date: '2026-11-16', amount: 100, pocket: '吃饭', covers: 1, auto: false,
  description: '', createdAt: '2026-11-16T04:00:00.000Z', ...over,
});

describe('周的口径', () => {
  it('周一是一周的开始', () => {
    expect(weekStartKey('2026-11-16')).toBe('2026-11-16');
    expect(weekStartKey('2026-11-22')).toBe('2026-11-16');
  });

  it('周日归上一个周一', () => {
    expect(weekStartKey('2026-11-15')).toBe('2026-11-09');
    expect(weekStartKey('2026-11-09')).toBe('2026-11-09');
  });

  it('一周是周一到周日七天', () => {
    const bounds = weekBoundsOf('2026-11-16');
    expect(bounds.end).toBe('2026-11-22');
  });
});

describe('日期按本地时区算', () => {
  it('UTC 时间戳换成本地日期，不会差一天', () => {
    // 2026-11-15 23:30 UTC = 2026-11-16 07:30 东八区
    expect(fmtDate('2026-11-15T23:30:00.000Z')).toBe('2026-11-16');
    // 2026-11-16 16:30 UTC = 2026-11-17 00:30 东八区
    expect(fmtDate('2026-11-16T16:30:00.000Z')).toBe('2026-11-17');
  });

  it('纯日期原样返回', () => {
    expect(fmtDate('2026-11-16')).toBe('2026-11-16');
    expect(fmtDate('')).toBe('');
    expect(fmtDate('不是日期')).toBe('');
  });

  it('本地日期时间不会被当成 UTC', () => {
    expect(fmtDate('2026-11-16T00:30:00')).toBe('2026-11-16');
    expect(fmtDate('2026-11-16T23:59:00')).toBe('2026-11-16');
  });

  it('短日期也跟着本地时区', () => {
    expect(fmtShort('2026-11-15T23:30:00.000Z')).toBe('11-16');
    expect(fmtShort('2026-11-16')).toBe('11-16');
  });
});

describe('口袋自动判断', () => {
  it('月卡、话费、储蓄、基金各归各的', () => {
    expect(classifyFinance('鸣潮月卡')).toBe('月卡');
    expect(classifyFinance('异环月卡续费')).toBe('月卡');
    expect(classifyFinance('话费充值')).toBe('话费');
    expect(classifyFinance('存起来')).toBe('储蓄');
    expect(classifyFinance('存钱')).toBe('储蓄');
    expect(classifyFinance('宽基指数定投')).toBe('基金');
  });

  it('表单占位符里给的示例都要归对口袋', () => {
    expect(classifyFinance('25 午饭食堂')).toBe('吃饭');
    expect(classifyFinance('15 月卡')).toBe('月卡');
    expect(classifyFinance('50 存起来')).toBe('储蓄');
  });

  it('吃饭只认吃的，水电不误伤', () => {
    expect(classifyFinance('午饭食堂')).toBe('吃饭');
    expect(classifyFinance('吃水果')).toBe('吃饭');
    expect(classifyFinance('奶茶')).toBe('吃饭');
    expect(classifyFinance('水费 30')).toBe('自由花');
    expect(classifyFinance('水电')).toBe('自由花');
  });

  it('认不出来就进自由花', () => {
    expect(classifyFinance('某某说不清的东西')).toBe('自由花');
  });
});

describe('摊 4 周的算法', () => {
  const monthly = entry({ id: 'm1', date: '2026-11-16', amount: 60, pocket: '月卡', covers: 4 });

  it('付款周开始往后摊四周', () => {
    expect(entryWeekShare(monthly, '2026-11-16')).toBe(15);
    expect(entryWeekShare(monthly, '2026-11-23')).toBe(15);
    expect(entryWeekShare(monthly, '2026-11-30')).toBe(15);
    expect(entryWeekShare(monthly, '2026-12-07')).toBe(15);
  });

  it('第五周开始不再摊', () => {
    expect(entryWeekShare(monthly, '2026-12-14')).toBe(0);
    expect(entryWeekShare(monthly, '2026-11-09')).toBe(0);
  });

  it('不摊的流水只算自己那一周', () => {
    const once = entry({ id: 'o1', date: '2026-11-18', amount: 25, covers: 1 });
    expect(entryWeekShare(once, '2026-11-16')).toBe(25);
    expect(entryWeekShare(once, '2026-11-23')).toBe(0);
  });
});

describe('按周汇总', () => {
  const rows = [
    entry({ id: 'a', date: '2026-11-16', amount: 60, pocket: '月卡', covers: 4 }),
    entry({ id: 'b', date: '2026-11-18', amount: 25, pocket: '吃饭', covers: 1 }),
    entry({ id: 'c', date: '2026-11-10', amount: 30, pocket: '自由花', covers: 1 }),
  ];

  it('本周已花 = 摊分 + 本周新流水', () => {
    expect(weekFinanceTotal(rows, '2026-11-16')).toBe(15 + 25);
  });

  it('下周已花只剩摊分', () => {
    expect(weekFinanceTotal(rows, '2026-11-23')).toBe(15);
  });

  it('上周只有上周的流水', () => {
    expect(weekFinanceTotal(rows, '2026-11-09')).toBe(30);
  });

  it('流水列表按日期倒序，只含本周', () => {
    const list = weekFinanceRows(rows, '2026-11-16');
    expect(list.map((row) => row.id)).toEqual(['b', 'a']);
  });
});

describe('复盘走势', () => {
  const financeRows = [
    entry({ id: 'm1', date: '2026-11-02', amount: 60, pocket: '月卡', covers: 4 }),
    entry({ id: 'b1', date: '2026-11-17', amount: 25, pocket: '吃饭', covers: 1 }),
  ];
  const task = (over: Partial<Task>): Task => ({
    id: 't', text: 'x', when: '', done: true, createdAt: '2026-11-01T00:00:00.000Z', completedAt: null, ...over,
  });
  const win = (over: Partial<Win>): Win => ({
    id: 'w', text: 'x', happenedOn: '2026-11-16', createdAt: '2026-11-16T00:00:00.000Z', star: false, ...over,
  });
  const tasks = [
    task({ id: 't1', completedAt: '2026-11-15T23:30:00.000Z' }), // 本地 11-16 07:30，算本周
    task({ id: 't2', completedAt: '2026-11-18T02:00:00.000Z' }),
    task({ id: 't3', done: false, completedAt: null }),
  ];
  const wins = [win({ id: 'w1', happenedOn: '2026-11-17' }), win({ id: 'w2', happenedOn: '2026-11-10' })];

  it('以结束周为最后一个点，往前八周', () => {
    const series = weeklySeries({ finance: financeRows, tasks, wins }, '2026-11-16', 8);
    expect(series).toHaveLength(8);
    expect(series.map((point) => point.weekStart)).toEqual([
      '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19',
      '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16',
    ]);
  });

  it('支出沿用摊分口径', () => {
    const series = weeklySeries({ finance: financeRows, tasks, wins }, '2026-11-16', 8);
    const byWeek = Object.fromEntries(series.map((point) => [point.weekStart, point.spend]));
    expect(byWeek['2026-11-02']).toBe(15);
    expect(byWeek['2026-11-09']).toBe(15);
    expect(byWeek['2026-11-16']).toBe(15 + 25);
    expect(byWeek['2026-10-26']).toBe(0);
  });

  it('完成任务按本地日期归周，跨月的 UTC 时间不会算错', () => {
    const series = weeklySeries({ finance: [], tasks, wins: [] }, '2026-11-16', 8);
    const byWeek = Object.fromEntries(series.map((point) => [point.weekStart, point.tasksDone]));
    expect(byWeek['2026-11-16']).toBe(2);
    expect(byWeek['2026-11-09']).toBe(0);
  });

  it('成功记录只算落在该周的', () => {
    const series = weeklySeries({ finance: [], tasks: [], wins }, '2026-11-16', 8);
    const byWeek = Object.fromEntries(series.map((point) => [point.weekStart, point.wins]));
    expect(byWeek['2026-11-16']).toBe(1);
    expect(byWeek['2026-11-09']).toBe(1);
  });
});

describe('金额格式', () => {
  it('负数前面带负号', () => {
    expect(formatMoney(500)).toBe('¥500.00');
    expect(formatMoney(0)).toBe('¥0.00');
    expect(formatMoney(-10)).toBe('-¥10.00');
  });
});
