import type { ModuleName } from './types';

// 每周生活费计划：每个星期都一样。改这里就能调整额度，六项加起来要等于 total
export const WEEKLY_PLAN = {
  total: 500,
  pockets: [
    { name: '吃饭', amount: 280 },
    { name: '自由花', amount: 80 },
    { name: '月卡', amount: 15, note: '鸣潮 + 异环 · 30/月 × 2，一周约 15' },
    { name: '话费', amount: 25, note: '100/月，一周 25' },
    { name: '储蓄', amount: 50 },
    { name: '基金', amount: 50 },
  ],
};

export const POCKETS = WEEKLY_PLAN.pockets.map((item) => item.name);
export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const MODULE_COPY: Record<ModuleName, { title: string; subtitle: string }> = {
  tasks: { title: '任务管理', subtitle: '脑子里悬着的事先倒进来，再决定哪天做。' },
  finance: { title: '财务管理', subtitle: '花的时候记一句就行，口袋自动帮你分。' },
  wins: { title: '成功记录', subtitle: '做成了就是做成了，再小也算数。' },
};

// 每套配色的主色点（素材库柔光色卡），同步给浏览器地址栏 theme-color
export const MODULE_THEME_COLOR: Record<ModuleName, string> = {
  tasks: '#9cc6e4',
  finance: '#eed4a2',
  wins: '#f0b6c6',
};
