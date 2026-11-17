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
export const REVIEW_STEP_KEYS = ['finance', 'wins', 'sops'];
export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const MODULE_COPY: Record<ModuleName, { kicker: string; title: string; description: string; documentTitle: string }> = {
  home: {
    kicker: 'OVERVIEW / 今日总览',
    title: '今天，先看这一页',
    description: '四个模块不是四份作业，而是一个回路：记录、观察、每周只调整一件事。',
    documentTitle: 'my-life-os · 今日总览',
  },
  tasks: {
    kicker: 'TASKS / 任务管理',
    title: '今天只做排得下的事',
    description: '先收进来，再决定什么时候做；排不下就往后挪，不必跟自己较劲。',
    documentTitle: 'my-life-os · 任务',
  },
  finance: {
    kicker: 'MONEY / 财务管理',
    title: '钱要花得明白',
    description: '只记生活费花出去的部分：金额、一句话描述。口袋按描述自动判断，随时都能手改。',
    documentTitle: 'my-life-os · 财务',
  },
  wins: {
    kicker: 'WINS / 成功记录',
    title: '把做到的事攒成证据',
    description: '只写已经做到的小事，不写应该做到的事。一周挑三条最打动自己的标 ★。',
    documentTitle: 'my-life-os · 成功记录',
  },
  sops: {
    kicker: 'SOP / 个人流程',
    title: '重复的事，少费一点脑',
    description: '一张流程卡只要四样：名称、触发条件、3–6 个步骤、完成标准。',
    documentTitle: 'my-life-os · 个人 SOP',
  },
  review: {
    kicker: 'REVIEW / 每周复盘',
    title: '一周只往前拧一格',
    description: '扫一眼生活留下的痕迹，下周只带走一个要用的小调整。',
    documentTitle: 'my-life-os · 每周复盘',
  },
};
