/* ============================================================
   my-life-os · v0.3（完整系统）
   模块：总览 / 任务 / 健康 / 财务 / 想法 / 成功 / SOP / 每周复盘
   - 原生 HTML / CSS / JS，不需要安装或构建
   - 数据只存在 localStorage，不会上传服务器
   - localStorage 不是备份：请定期点「导出全部」
   ============================================================ */

const STORAGE_KEYS = Object.freeze({
  sops: 'mylifeos.sops.v1',
  wins: 'mylifeos.wins.v1',
  tasks: 'mylifeos.tasks.v1',
  finance: 'mylifeos.finance.v1',
  reviews: 'mylifeos.reviews.v1',
});

// 每周生活费计划：每个星期都一样。改这里就能调整额度，六项加起来要等于 total
const WEEKLY_PLAN = {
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
const POCKETS = WEEKLY_PLAN.pockets.map((item) => item.name);

// 旧版本按六个分类记的流水，读进来时换到现在的口袋
const LEGACY_CATEGORY_POCKET = {
  餐饮: '吃饭',
  交通: '自由花',
  购物: '自由花',
  学习: '自由花',
  娱乐: '自由花',
  其他: '自由花',
};
const REVIEW_STEP_KEYS = ['finance', 'wins', 'sops'];
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const data = {
  sops: [],
  wins: [],
  tasks: [],
  finance: [],
  reviews: [],
};

const ui = {
  activeModule: 'home',
  sopOpenId: null,
  editingSopId: null,
  editingTaskId: null,
  taskFilter: 'today',
  financeWeekStart: '',
  toastTimer: null,
  reviewSaveTimer: null,
};

const $ = (id) => document.getElementById(id);
const sopDialog = $('sopDialog');
const taskDialog = $('taskDialog');
const toastEl = $('toast');

/* ============================================================
   通用工具
   ============================================================ */

function todayStr() {
  return dateKey(new Date());
}

function dateKey(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function parseDateKey(value) {
  const parts = (value || '').slice(0, 10).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function addDays(date, amount) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + amount);
  return copy;
}

function fmtShort(value) {
  if (!value) return '';
  const parts = String(value).slice(0, 10).split('-');
  return parts.length === 3 ? parts[1] + '-' + parts[2] : value;
}

function fmtDate(value) {
  if (!value) return '';
  const date = parseDateKey(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function nowIso() {
  return new Date().toISOString();
}

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function formatMoney(value) {
  const number = Number(value) || 0;
  return (number < 0 ? '-¥' : '¥') + Math.abs(number).toFixed(2);
}

function currentWeekBounds() {
  return weekBoundsOf(weekStartKey(todayStr()));
}

function weekStartKey(value) {
  const date = value ? parseDateKey(value) : new Date();
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return dateKey(monday);
}

function weekBoundsOf(startKey) {
  const startDate = parseDateKey(startKey);
  return { start: startKey, end: dateKey(addDays(startDate, 6)), startDate, endDate: addDays(startDate, 6) };
}

function getWeekNumber(date) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
}

function isThisWeek(value) {
  if (!value) return false;
  const key = String(value).slice(0, 10);
  const week = currentWeekBounds();
  return key >= week.start && key <= week.end;
}

function weekdayName(value) {
  return WEEKDAYS[parseDateKey(value).getDay()];
}

function formatDateTimeShort(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return (date.getMonth() + 1) + '月' + date.getDate() + '日 ' +
    String(date.getHours()).padStart(2, '0') + ':' +
    String(date.getMinutes()).padStart(2, '0');
}

function makeButton(text, className, onClick, title) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  if (title) {
    button.title = title;
    button.setAttribute('aria-label', title);
  }
  button.addEventListener('click', onClick);
  return button;
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

/* ---------- 本地存储 ---------- */
function readList(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn('读取本地数据失败：', key, error);
    return [];
  }
}

function writeList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch (error) {
    toast('保存失败：浏览器本地存储不可用');
    console.warn('写入本地数据失败：', key, error);
    return false;
  }
}

function commit(moduleName) {
  writeList(STORAGE_KEYS[moduleName], data[moduleName]);
  renderNav();
  if (ui.activeModule === moduleName) renderModule(moduleName);
  if (ui.activeModule === 'home') renderHome();
  if (ui.activeModule === 'review' && moduleName !== 'reviews') renderReviewSummaries();
}

/* ============================================================
   数据标准化
   ============================================================ */

function exampleSop() {
  const now = nowIso();
  return {
    id: uid(),
    name: '每日学习 SOP',
    trigger: '每天 20:00 坐到桌前',
    steps: [
      '打开昨天的笔记，找到上次停下的位置',
      '只啃一个知识点，专注学 25 分钟',
      '立刻练 15 分钟，做出一个小结果',
      '写 3 行笔记，标好进度后收工',
    ],
    doneWhen: '笔记多了 3 行，并且练习有产出',
    version: 1,
    runCount: 0,
    lastCompletedAt: null,
    checkedSteps: [],
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeSop(item) {
  const now = nowIso();
  const steps = Array.isArray(item.steps)
    ? item.steps.map((step) => String(step).trim()).filter(Boolean).slice(0, 6)
    : [];
  return {
    id: item.id || uid(),
    name: String(item.name || '').trim(),
    trigger: String(item.trigger || '').trim(),
    steps,
    doneWhen: String(item.doneWhen || '').trim(),
    version: Math.max(1, Number(item.version) || 1),
    runCount: Math.max(0, Number(item.runCount) || 0),
    lastCompletedAt: item.lastCompletedAt || null,
    checkedSteps: Array.isArray(item.checkedSteps)
      ? item.checkedSteps.filter((index) => Number.isInteger(index) && index >= 0 && index < steps.length)
      : [],
    createdAt: item.createdAt || now,
    updatedAt: item.updatedAt || item.createdAt || now,
  };
}

function isValidSop(item) {
  return Boolean(item && typeof item.name === 'string' && item.name.trim() &&
    typeof item.trigger === 'string' && item.trigger.trim() &&
    Array.isArray(item.steps) &&
    item.steps.filter((step) => String(step).trim()).length >= 3 &&
    typeof item.doneWhen === 'string' && item.doneWhen.trim());
}

function normalizeWin(item) {
  return {
    id: item.id || uid(),
    text: String(item.text || '').trim(),
    happenedOn: fmtDate(item.happenedOn) || todayStr(),
    createdAt: item.createdAt || nowIso(),
    star: Boolean(item.star),
  };
}

function normalizeTask(item) {
  return {
    id: item.id || uid(),
    text: String(item.text || '').trim(),
    when: typeof item.when === 'string' ? item.when : '',
    done: Boolean(item.done),
    createdAt: item.createdAt || nowIso(),
    completedAt: item.completedAt || null,
  };
}

function normalizeFinance(item) {
  const pocket = POCKETS.includes(item.pocket)
    ? item.pocket
    : (LEGACY_CATEGORY_POCKET[item.category] || '自由花');
  return {
    id: item.id || uid(),
    date: fmtDate(item.date) || todayStr(),
    amount: Math.max(0, Number(item.amount) || 0),
    pocket,
    covers: Math.max(1, Math.round(Number(item.covers) || 1)),
    auto: Boolean(item.auto),
    description: String(item.description || '').trim(),
    createdAt: item.createdAt || nowIso(),
  };
}

function normalizeReview(item) {
  const doneSteps = Array.isArray(item.doneSteps)
    ? item.doneSteps.filter((step) => REVIEW_STEP_KEYS.includes(step))
    : [];
  return {
    weekStart: fmtDate(item.weekStart),
    doneSteps,
    finding: String(item.finding || item.healthFinding || ''),
    adjustment: String(item.adjustment || ''),
    sopPick: String(item.sopPick || ''),
    updatedAt: item.updatedAt || null,
  };
}

/* ============================================================
   导航 / 页面骨架
   ============================================================ */

const MODULE_COPY = {
  home: {
    kicker: 'OVERVIEW / 今日总览',
    title: '今天，先看这一页',
    description: '四个模块不是四份作业，而是一个回路：记录、观察、每周只调整一件事。',
    documentTitle: 'my-life-os · 今日总览',
  },
  tasks: {
    kicker: 'TASKS / 任务管理',
    title: '今天只做排得下的事',
    description: '有时间的进日程，没时间的先进收件箱。今天超过 5–7 件，就往下挪。',
    documentTitle: 'my-life-os · 任务',
  },
  finance: {
    kicker: 'MONEY / 财务管理',
    title: '钱要花得明白',
    description: '只记生活费花出去的部分：金额、一句话描述。口袋按描述自动判断，随时都能手改。',
    documentTitle: 'my-life-os · 财务',
  },
  wins: {
    kicker: 'SMALL WINS / 成功记录',
    title: '把做成的，留下来',
    description: '只写今天真的做到的一件小事。自我怀疑时，回来翻这一页。',
    documentTitle: 'my-life-os · 成功记录',
  },
  sops: {
    kicker: 'PERSONAL SOP / 个人流程',
    title: '把重复的，写成流程',
    description: '触发条件、步骤、完成标准。每周只改最不顺的一条，版本号往后走。',
    documentTitle: 'my-life-os · 个人 SOP',
  },
  review: {
    kicker: 'WEEKLY REVIEW / 每周复盘',
    title: '一周只改一件事',
    description: '财务、成功、SOP 各扫一眼，最后只带走一个下周要用的小调整。',
    documentTitle: 'my-life-os · 每周复盘',
  },
};

const VIEW_IDS = {
  home: 'homeView',
  tasks: 'tasksView',
  finance: 'financeView',
  wins: 'winsView',
  sops: 'sopsView',
  review: 'reviewView',
};

function showModule(moduleName) {
  if (!VIEW_IDS[moduleName]) return;
  ui.activeModule = moduleName;
  const copy = MODULE_COPY[moduleName];

  document.querySelectorAll('[data-module]').forEach((button) => {
    const active = button.dataset.module === moduleName;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });

  Object.entries(VIEW_IDS).forEach(([name, id]) => {
    $(id).hidden = name !== moduleName;
  });

  $('moduleKicker').textContent = copy.kicker;
  $('moduleTitle').textContent = copy.title;
  $('moduleDescription').textContent = copy.description;
  document.title = copy.documentTitle;
  renderNav();
  renderModule(moduleName);
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderModule(moduleName) {
  const renderers = {
    home: renderHome,
    tasks: renderTasks,
    finance: renderFinance,
    wins: renderWins,
    sops: renderSops,
    review: renderReview,
  };
  if (renderers[moduleName]) renderers[moduleName]();
}

function renderNav() {
  const today = todayStr();
  const openToday = data.tasks.filter((task) => !task.done && task.when && task.when.slice(0, 10) <= today).length;
  const review = ensureReview(false);
  const reviewDone = review ? review.doneSteps.length : 0;

  $('navTasksState').textContent = openToday + ' 件';
  $('navSopsState').textContent = data.sops.length + ' 张';
  $('navReviewState').textContent = reviewDone + ' / ' + REVIEW_STEP_KEYS.length;
}

/* ============================================================
   00 总览
   ============================================================ */

function renderHome() {
  const now = new Date();
  const week = currentWeekBounds();
  $('homeWeekLabel').textContent = 'WEEK ' + getWeekNumber(now) + ' / 本周';
  $('homeDayline').textContent = now.getFullYear() + ' 年 ' + (now.getMonth() + 1) + ' 月 ' +
    now.getDate() + ' 日 · ' + WEEKDAYS[now.getDay()];

  const today = todayStr();
  const relevant = data.tasks
    .filter((task) => task.when && task.when.slice(0, 10) <= today && (!task.done || task.when.slice(0, 10) === today))
    .sort(sortTasks);
  const doneCount = relevant.filter((task) => task.done).length;

  const listEl = $('homeTaskList');
  listEl.innerHTML = '';
  relevant.slice(0, 5).forEach((task) => listEl.appendChild(buildCompactTask(task)));
  $('homeTaskEmpty').hidden = relevant.length > 0;
  $('homeTodayCount').textContent = doneCount + ' / ' + relevant.length;

  const weekSpend = weekFinanceTotal(week.start);
  const weekWins = data.wins.filter((win) => isThisWeek(win.happenedOn)).length;
  const weekTasksDone = data.tasks.filter((task) => task.completedAt && isThisWeek(task.completedAt)).length;

  $('homeFinanceValue').textContent = '已花 ' + formatMoney(weekSpend) + ' / ' + WEEKLY_PLAN.total;
  $('homeWinValue').textContent = '本周 ' + weekWins + ' 条';
  $('homeSopValue').textContent = '共 ' + data.sops.length + ' 张流程卡';

  const review = ensureReview(false);
  const reviewDone = review ? review.doneSteps.length : 0;
  $('homeReviewProgress').textContent = reviewDone + ' / ' + REVIEW_STEP_KEYS.length;
  $('homeReviewBar').style.width = reviewDone / REVIEW_STEP_KEYS.length * 100 + '%';

  $('homeWeekTasks').textContent = weekTasksDone;
  $('homeWeekWins').textContent = weekWins;
  $('homeWeekSpend').textContent = weekSpend.toFixed(2);
}

function buildCompactTask(task) {
  const row = document.createElement('div');
  row.className = 'compact-task' + (task.done ? ' is-done' : '');

  const label = document.createElement('label');
  label.className = 'compact-task-check';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = task.done;
  checkbox.setAttribute('aria-label', '完成任务：' + task.text);
  checkbox.addEventListener('change', () => toggleTask(task.id, checkbox.checked));
  label.appendChild(checkbox);

  const text = document.createElement('span');
  text.className = 'compact-task-text';
  text.textContent = task.text;

  const meta = document.createElement('span');
  meta.className = 'compact-task-time' + (isTaskOverdue(task) ? ' is-overdue' : '');
  meta.textContent = isTaskOverdue(task) ? '已逾期' : (task.when ? '今天' : '收件箱');

  row.append(label, text, meta);
  return row;
}

/* ============================================================
   01 任务
   ============================================================ */

function sortTasks(a, b) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const aKey = a.when || '9999-12-31T23:59';
  const bKey = b.when || '9999-12-31T23:59';
  return aKey.localeCompare(bKey);
}

function isTaskOverdue(task) {
  return Boolean(!task.done && task.when && task.when.slice(0, 10) < todayStr());
}

function taskMeta(task) {
  const parts = [];
  if (!task.when) parts.push('收件箱');
  else {
    const date = task.when.slice(0, 10);
    if (date < todayStr()) parts.push('已逾期 · ' + fmtShort(date));
    else if (date === todayStr()) parts.push('今天');
    else parts.push(fmtShort(date) + ' · ' + weekdayName(date));
    if (task.when.includes('T')) parts.push(task.when.split('T')[1].slice(0, 5));
  }
  if (task.done) parts.push('已完成');
  return parts.join(' · ');
}

function visibleTasks() {
  const today = todayStr();
  if (ui.taskFilter === 'inbox') {
    return data.tasks.filter((task) => !task.done && !task.when).sort(sortTasks);
  }
  if (ui.taskFilter === 'all') return data.tasks.slice().sort(sortTasks);
  return data.tasks.filter((task) => task.when && task.when.slice(0, 10) <= today).sort(sortTasks);
}

function renderTasks() {
  const today = todayStr();
  const openToday = data.tasks.filter((task) => !task.done && task.when && task.when.slice(0, 10) <= today).length;
  const inbox = data.tasks.filter((task) => !task.done && !task.when).length;
  const doneWeek = data.tasks.filter((task) => task.completedAt && isThisWeek(task.completedAt)).length;
  $('taskStats').textContent = openToday + ' 件今天未完成  /  ' + inbox + ' 件收件箱  /  本周完成 ' + doneWeek + ' 件';

  document.querySelectorAll('[data-task-filter]').forEach((button) => {
    button.classList.toggle('active', button.dataset.taskFilter === ui.taskFilter);
  });

  const tasks = visibleTasks();
  const listEl = $('taskList');
  listEl.innerHTML = '';
  tasks.forEach((task) => listEl.appendChild(buildTaskRow(task)));
  $('taskEmpty').hidden = tasks.length > 0;
}

function buildTaskRow(task) {
  const row = document.createElement('article');
  row.className = 'task-row' + (task.done ? ' is-done' : '');

  const label = document.createElement('label');
  label.className = 'task-check';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = task.done;
  checkbox.setAttribute('aria-label', '完成任务：' + task.text);
  checkbox.addEventListener('change', () => toggleTask(task.id, checkbox.checked));
  label.appendChild(checkbox);

  const body = document.createElement('div');
  body.className = 'task-body';
  const text = document.createElement('p');
  text.className = 'task-text';
  text.textContent = task.text;
  const meta = document.createElement('p');
  meta.className = 'task-meta' + (isTaskOverdue(task) ? ' is-overdue' : '');
  meta.textContent = taskMeta(task);
  body.append(text, meta);

  const actions = document.createElement('div');
  actions.className = 'task-actions';
  actions.append(
    makeButton(task.when ? '改期' : '安排', 'text-btn', () => openTaskEditor(task.id), '调整任务安排'),
    makeButton('删除', 'text-btn danger', () => deleteTask(task.id), '删除任务'),
  );
  row.append(label, body, actions);
  return row;
}

function toDateTimeLocal(value) {
  if (!value) return '';
  if (value.includes('T')) return value.slice(0, 16);
  return value.slice(0, 10) + 'T23:59';
}

function openTaskEditor(id) {
  const task = data.tasks.find((item) => item.id === id);
  if (!task) return;
  ui.editingTaskId = id;
  $('taskDialogTitle').textContent = task.when ? '调整这件事的安排' : '安排这件事';
  $('taskEditText').value = task.text;
  $('taskEditWhen').value = toDateTimeLocal(task.when);
  if (typeof taskDialog.showModal === 'function') taskDialog.showModal();
  else taskDialog.setAttribute('open', '');
  setTimeout(() => $('taskEditText').focus(), 0);
}

function closeTaskEditor() {
  ui.editingTaskId = null;
  if (typeof taskDialog.close === 'function') taskDialog.close();
  else taskDialog.removeAttribute('open');
}

function saveTaskEdit(event) {
  event.preventDefault();
  const task = data.tasks.find((item) => item.id === ui.editingTaskId);
  if (!task) return;
  const text = $('taskEditText').value.trim();
  if (!text) {
    toast('任务还需要一句话');
    $('taskEditText').focus();
    return;
  }
  task.text = text;
  task.when = $('taskEditWhen').value || '';
  commit('tasks');
  closeTaskEditor();
  toast(task.when ? '已重新安排' : '已退回收件箱');
}

function createTask(text, when) {
  const value = text.trim();
  if (!value) {
    toast('先写一句要做的事');
    return false;
  }
  data.tasks.unshift({
    id: uid(),
    text: value,
    when: when || '',
    done: false,
    createdAt: nowIso(),
    completedAt: null,
  });
  commit('tasks');
  return true;
}

function toggleTask(id, done) {
  const task = data.tasks.find((item) => item.id === id);
  if (!task) return;
  task.done = done;
  task.completedAt = done ? nowIso() : null;
  commit('tasks');
}

function deleteTask(id) {
  const task = data.tasks.find((item) => item.id === id);
  if (!task) return;
  if (!confirm('删除「' + task.text + '」？')) return;
  data.tasks = data.tasks.filter((item) => item.id !== id);
  commit('tasks');
  toast('已删除这条任务');
}

/* ============================================================
   03 财务
   ============================================================ */

function classifyFinance(description) {
  const text = description.toLowerCase();
  const rules = [
    { pocket: '月卡', words: ['月卡', '鸣潮', '异环', '二游', '会员', '订阅', '包月'] },
    { pocket: '话费', words: ['话费', '流量', '手机卡', '话费充值'] },
    { pocket: '储蓄', words: ['储蓄', '存钱', '存款', '存下'] },
    { pocket: '基金', words: ['基金', '宽基', '指数', '定投', '理财'] },
    { pocket: '吃饭', words: ['饭', '食堂', '外卖', '早餐', '午餐', '晚餐', '吃', '奶茶', '咖啡', '零食', '水果', '水'] },
  ];
  const hit = rules.find((rule) => rule.words.some((word) => text.includes(word)));
  return hit ? hit.pocket : '自由花';
}

function setFinanceHint() {
  const description = $('financeDesc').value.trim();
  const selected = $('financePocket').value;
  if (selected !== 'auto') {
    $('financeAutoHint').textContent = '手动口袋：' + selected + '。保存后仍可在流水里改。';
    return;
  }
  const pocket = description ? classifyFinance(description) : '';
  $('financeAutoHint').textContent = description
    ? '系统判断：' + pocket + '。口袋留着「自动判断」就会按描述归类。'
    : '系统会按描述自动判断口袋；拿不准就留在「自动判断」，默认进自由花。';
}

function weekFinanceRows(startKey) {
  const bounds = weekBoundsOf(startKey);
  return data.finance
    .filter((entry) => entry.date >= bounds.start && entry.date <= bounds.end)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });
}

// 一笔流水可能摊到好几周（月卡 60 摊 4 周），这里算它落在某一周多少
function entryWeekShare(entry, weekStart) {
  const covers = entry.covers || 1;
  const weeks = Math.round((parseDateKey(weekStart) - parseDateKey(weekStartKey(entry.date))) / (86400000 * 7));
  return weeks >= 0 && weeks < covers ? entry.amount / covers : 0;
}

function weekFinanceTotal(startKey) {
  return data.finance.reduce((sum, entry) => sum + entryWeekShare(entry, startKey), 0);
}

function shiftFinanceWeek(days) {
  ui.financeWeekStart = dateKey(addDays(parseDateKey(ui.financeWeekStart), days));
  renderFinance();
}

function backToThisWeek() {
  ui.financeWeekStart = currentWeekBounds().start;
  renderFinance();
}

function renderFinance() {
  if (!ui.financeWeekStart) ui.financeWeekStart = currentWeekBounds().start;
  const thisWeek = currentWeekBounds().start;
  if (ui.financeWeekStart > thisWeek) ui.financeWeekStart = thisWeek;

  const bounds = weekBoundsOf(ui.financeWeekStart);
  const rows = weekFinanceRows(ui.financeWeekStart);
  const spent = weekFinanceTotal(ui.financeWeekStart);
  const remaining = WEEKLY_PLAN.total - spent;
  const isCurrentWeek = ui.financeWeekStart === thisWeek;

  $('financeBudget').textContent = formatMoney(WEEKLY_PLAN.total);
  $('financeExpense').textContent = formatMoney(spent);
  $('financeRemain').textContent = formatMoney(remaining);
  $('financeRemainCell').classList.toggle('is-over', remaining < 0);
  $('financeCount').textContent = rows.length + ' 笔';
  $('financeWeekHint').textContent = isCurrentWeek ? '本周' : '第 ' + getWeekNumber(parseDateKey(bounds.start)) + ' 周';
  $('financeWeekLabel').textContent = fmtShort(bounds.start) + ' ~ ' + fmtShort(bounds.end);
  $('financeNextWeek').disabled = isCurrentWeek;
  $('financeBackThisWeek').hidden = isCurrentWeek;

  renderFinancePockets(ui.financeWeekStart);
  renderFinanceList(rows, ui.financeWeekStart);
  setFinanceHint();
}

function renderFinancePockets(weekStart) {
  const el = $('financeBreakdown');
  el.innerHTML = '';
  const spent = {};
  data.finance.forEach((entry) => {
    const share = entryWeekShare(entry, weekStart);
    if (share) spent[entry.pocket] = (spent[entry.pocket] || 0) + share;
  });

  WEEKLY_PLAN.pockets.forEach((pocket) => {
    const used = spent[pocket.name] || 0;
    const left = pocket.amount - used;
    const row = document.createElement('div');
    row.className = 'breakdown-row' + (left < 0 ? ' is-over' : '');

    const top = document.createElement('div');
    top.className = 'breakdown-top';
    const label = document.createElement('span');
    label.textContent = pocket.name;
    if (pocket.note) {
      const note = document.createElement('small');
      note.className = 'pocket-note';
      note.textContent = pocket.note;
      label.appendChild(note);
    }
    const value = document.createElement('strong');
    value.textContent = formatMoney(used);
    top.append(label, value);

    const bar = document.createElement('div');
    bar.className = 'breakdown-bar';
    const fill = document.createElement('span');
    fill.style.width = Math.min(100, used / pocket.amount * 100) + '%';
    bar.appendChild(fill);

    const foot = document.createElement('p');
    foot.className = 'pocket-left';
    foot.textContent = '预算 ' + formatMoney(pocket.amount)
      + (left < 0 ? ' · 超 ' + formatMoney(-left) : ' · 剩 ' + formatMoney(left));

    row.append(top, bar, foot);
    el.appendChild(row);
  });
}

function renderFinanceList(rows, weekStart) {
  const listEl = $('financeList');
  listEl.innerHTML = '';
  $('financeEmpty').hidden = rows.length > 0;
  // 没记新流水、但月卡话费这类摊分还在算，说明一句，免得以为账错了
  $('financeEmpty').textContent = weekFinanceTotal(weekStart) > 0
    ? '这一周没有新流水；月卡、话费这类按摊分还在算，已花里已经含着。'
    : '这一周还没有流水。先记一笔，周末复盘才看得清。';

  rows.forEach((entry) => {
    const row = document.createElement('article');
    row.className = 'finance-row';

    const date = document.createElement('span');
    date.className = 'finance-date';
    date.textContent = fmtShort(entry.date);

    const copy = document.createElement('div');
    copy.className = 'finance-copy';
    const description = document.createElement('p');
    description.className = 'finance-desc';
    description.textContent = entry.description;
    const categoryWrap = document.createElement('div');
    categoryWrap.className = 'finance-cat';
    const select = document.createElement('select');
    select.setAttribute('aria-label', '修改「' + entry.description + '」的口袋');
    POCKETS.forEach((pocket) => {
      const option = document.createElement('option');
      option.value = pocket;
      option.textContent = pocket;
      option.selected = entry.pocket === pocket;
      select.appendChild(option);
    });
    select.addEventListener('change', () => {
      entry.pocket = select.value;
      entry.auto = false;
      commit('finance');
    });
    categoryWrap.append('口袋 ', select);
    if (entry.covers > 1) {
      const tag = document.createElement('span');
      tag.className = 'finance-tag';
      tag.textContent = '摊 ' + entry.covers + ' 周 · 每周 ' + formatMoney(entry.amount / entry.covers);
      categoryWrap.appendChild(tag);
    }
    copy.append(description, categoryWrap);

    const amount = document.createElement('span');
    amount.className = 'finance-amount';
    amount.textContent = '−' + formatMoney(entry.amount).replace('¥', '¥ ');
    amount.setAttribute('aria-label', '支出 ' + formatMoney(entry.amount));

    const actions = document.createElement('div');
    actions.appendChild(makeButton('删除', 'text-btn danger', () => deleteFinance(entry.id), '删除这笔流水'));

    row.append(date, copy, amount, actions);
    listEl.appendChild(row);
  });
}

function saveFinance(event) {
  event.preventDefault();
  const description = $('financeDesc').value.trim();
  const amount = Number($('financeAmount').value);
  const date = $('financeDate').value || todayStr();
  const chosen = $('financePocket').value;
  const pocket = chosen === 'auto' ? classifyFinance(description) : chosen;
  const covers = Math.max(1, Math.round(Number($('financeCovers').value) || 1));

  if (!description) return toast('写一句这笔钱花在哪');
  if (!Number.isFinite(amount) || amount <= 0) return toast('金额需要大于 0');

  data.finance.unshift({
    id: uid(),
    date,
    amount,
    pocket,
    covers,
    auto: chosen === 'auto',
    description,
    createdAt: nowIso(),
  });
  ui.financeWeekStart = weekStartKey(date);
  commit('finance');
  $('financeDesc').value = '';
  $('financeAmount').value = '';
  $('financePocket').value = 'auto';
  $('financeCovers').value = '1';
  setFinanceHint();
  toast('记下了：' + formatMoney(amount) + ' · ' + pocket + (covers > 1 ? ' · 摊 ' + covers + ' 周' : ''));
  $('financeDesc').focus();
}

// 首页快捷记账：只管今天的吃饭钱，月卡话费那些去财务页记
function saveHomeFinance(event) {
  event.preventDefault();
  const amount = Number($('homeFinanceAmount').value);
  if (!Number.isFinite(amount) || amount <= 0) return toast('金额需要大于 0');

  data.finance.unshift({
    id: uid(),
    date: todayStr(),
    amount,
    pocket: '吃饭',
    covers: 1,
    auto: true,
    description: $('homeFinanceDesc').value.trim() || '今日吃饭',
    createdAt: nowIso(),
  });
  commit('finance');
  $('homeFinanceAmount').value = '';
  $('homeFinanceDesc').value = '';
  toast('记下了：' + formatMoney(amount) + ' · 吃饭');
  $('homeFinanceAmount').focus();
}

function deleteFinance(id) {
  const entry = data.finance.find((item) => item.id === id);
  if (!entry) return;
  if (!confirm('删除「' + entry.description + '」这笔流水？')) return;
  data.finance = data.finance.filter((item) => item.id !== id);
  commit('finance');
  toast('已删除这笔流水');
}

/* ============================================================
   05 成功记录
   ============================================================ */

function renderWins() {
  const starCount = data.wins.filter((item) => item.star).length;
  $('stats').textContent = data.wins.length
    ? String(data.wins.length).padStart(2, '0') + ' 条记录  /  标 ★ ' + starCount + ' 条'
    : '00 条记录  /  第一条小事也算';
  $('empty').hidden = data.wins.length > 0;

  const listEl = $('list');
  listEl.innerHTML = '';
  data.wins.forEach((item) => listEl.appendChild(buildWinItem(item)));
}

function buildWinItem(item) {
  const row = document.createElement('article');
  row.className = 'win-item' + (item.star ? ' starred' : '');

  const starButton = makeButton(item.star ? '★' : '☆', 'star-btn' + (item.star ? ' on' : ''), () => {
    item.star = !item.star;
    commit('wins');
  }, item.star ? '取消标星' : '标星');

  const body = document.createElement('div');
  body.className = 'win-body';
  const text = document.createElement('p');
  text.className = 'win-text';
  text.textContent = item.text;
  const meta = document.createElement('p');
  meta.className = 'win-meta';
  meta.textContent = '发生 ' + fmtShort(item.happenedOn) + '  /  记于 ' + fmtShort(String(item.createdAt).slice(0, 10));
  body.append(text, meta);

  const deleteButton = makeButton('删除', 'text-btn danger', () => {
    if (!confirm('删除这条成功记录？')) return;
    data.wins = data.wins.filter((entry) => entry.id !== item.id);
    commit('wins');
    toast('已删除这条记录');
  }, '删除成功记录');

  row.append(starButton, body, deleteButton);
  return row;
}

function addWin() {
  const textEl = $('inputText');
  const text = textEl.value.trim();
  if (!text) {
    textEl.focus();
    toast('先写一句已经做成的事');
    return;
  }
  data.wins.unshift({
    id: uid(),
    text,
    happenedOn: $('inputDate').value || todayStr(),
    createdAt: nowIso(),
    star: false,
  });
  commit('wins');
  textEl.value = '';
  $('inputDate').value = todayStr();
  textEl.focus();
  toast('记下了，这件小事算数');
}

/* ============================================================
   06 个人 SOP
   ============================================================ */

function renderSops() {
  const totalRuns = data.sops.reduce((sum, sop) => sum + (sop.runCount || 0), 0);
  $('sopStats').textContent = data.sops.length
    ? String(data.sops.length).padStart(2, '0') + ' 张流程卡  /  累计执行 ' + totalRuns + ' 次'
    : '还没有流程卡  /  先从一件重复的事开始';
  $('sopEmpty').hidden = data.sops.length > 0;

  const listEl = $('sopList');
  listEl.innerHTML = '';
  data.sops.forEach((sop, index) => listEl.appendChild(buildSopCard(sop, index)));
}

function buildSopCard(sop, index) {
  const card = document.createElement('article');
  const isRunning = ui.sopOpenId === sop.id;
  card.className = 'sop-card' + (isRunning ? ' is-running' : '');
  card.dataset.id = sop.id;

  const top = document.createElement('div');
  top.className = 'sop-card-top';
  const number = document.createElement('span');
  number.className = 'sop-number';
  number.setAttribute('aria-hidden', 'true');
  number.textContent = String(index + 1).padStart(2, '0');

  const heading = document.createElement('div');
  const titleRow = document.createElement('div');
  titleRow.className = 'sop-title-row';
  const title = document.createElement('h2');
  title.textContent = sop.name;
  const version = document.createElement('span');
  version.className = 'version-badge';
  version.textContent = 'v' + sop.version;
  titleRow.append(title, version);
  const updated = document.createElement('p');
  updated.className = 'sop-updated';
  updated.textContent = '最后修改 ' + fmtShort(sop.updatedAt || sop.createdAt);
  heading.append(titleRow, updated);

  const actions = document.createElement('div');
  actions.className = 'sop-card-actions';
  actions.append(
    makeButton('修改', 'text-btn', () => openSopEditor(sop.id), '修改 ' + sop.name),
    makeButton('删除', 'text-btn danger', () => deleteSop(sop.id), '删除 ' + sop.name),
  );
  top.append(number, heading, actions);

  const facts = document.createElement('dl');
  facts.className = 'sop-facts';
  facts.append(buildSopFact('WHEN / 触发条件', sop.trigger), buildSopFact('DONE / 完成标准', sop.doneWhen));

  const runBar = document.createElement('div');
  runBar.className = 'sop-run-bar';
  const meta = document.createElement('div');
  meta.className = 'run-meta';
  const stepMeta = document.createElement('span');
  stepMeta.textContent = sop.steps.length + ' 个步骤';
  const runMeta = document.createElement('span');
  runMeta.textContent = '已完成 ';
  const runStrong = document.createElement('strong');
  runStrong.textContent = String(sop.runCount || 0).padStart(2, '0');
  runMeta.append(runStrong, document.createTextNode(' 次'));
  meta.append(stepMeta, runMeta);
  const toggleButton = makeButton(
    isRunning ? '收起流程 ↑' : '开始执行 →',
    'btn ' + (isRunning ? 'btn-ghost' : 'btn-secondary'),
    () => {
      ui.sopOpenId = isRunning ? null : sop.id;
      renderSops();
    },
  );
  toggleButton.setAttribute('aria-expanded', String(isRunning));
  runBar.append(meta, toggleButton);

  card.append(top, facts, runBar);
  if (isRunning) card.appendChild(buildSopRunner(sop));
  return card;
}

function buildSopFact(label, value) {
  const wrapper = document.createElement('div');
  wrapper.className = 'sop-fact';
  const term = document.createElement('dt');
  term.textContent = label;
  const detail = document.createElement('dd');
  detail.textContent = value;
  wrapper.append(term, detail);
  return wrapper;
}

function buildSopRunner(sop) {
  const runner = document.createElement('div');
  runner.className = 'sop-runner';

  const heading = document.createElement('div');
  heading.className = 'runner-heading';
  const title = document.createElement('h3');
  title.textContent = '本次执行';
  const progress = document.createElement('span');
  progress.className = 'run-progress';
  heading.append(title, progress);

  const list = document.createElement('ol');
  list.className = 'step-list';
  sop.steps.forEach((stepText, index) => {
    const item = document.createElement('li');
    const isChecked = sop.checkedSteps.includes(index);
    item.className = 'step-item' + (isChecked ? ' is-checked' : '');

    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = isChecked;
    checkbox.setAttribute('aria-label', '步骤 ' + (index + 1) + '：' + stepText);
    checkbox.addEventListener('change', () => {
      const checked = new Set(sop.checkedSteps);
      if (checkbox.checked) checked.add(index);
      else checked.delete(index);
      sop.checkedSteps = Array.from(checked).sort((a, b) => a - b);
      item.classList.toggle('is-checked', checkbox.checked);
      writeList(STORAGE_KEYS.sops, data.sops);
      updateRunProgress(runner, sop);
    });

    const text = document.createElement('span');
    text.className = 'step-text';
    text.textContent = stepText;
    label.append(checkbox, text);
    item.appendChild(label);
    list.appendChild(item);
  });

  const completeBar = document.createElement('div');
  completeBar.className = 'run-complete-bar';
  const lastRun = document.createElement('p');
  lastRun.className = 'last-run';
  lastRun.textContent = sop.lastCompletedAt
    ? '上次完成：' + fmtDate(sop.lastCompletedAt.slice(0, 10))
    : '第一次走完，就算流程真正开始运转。';
  const actions = document.createElement('div');
  actions.append(
    makeButton('清空打勾', 'btn btn-ghost', () => {
      sop.checkedSteps = [];
      writeList(STORAGE_KEYS.sops, data.sops);
      renderSops();
    }),
    makeButton('完成本次', 'btn btn-primary complete-run', () => completeSopRun(sop.id)),
  );
  completeBar.append(lastRun, actions);

  runner.append(heading, list, completeBar);
  updateRunProgress(runner, sop);
  return runner;
}

function updateRunProgress(runner, sop) {
  const checkedCount = sop.checkedSteps.length;
  const total = sop.steps.length;
  runner.querySelector('.run-progress').textContent =
    String(checkedCount).padStart(2, '0') + ' / ' + String(total).padStart(2, '0');
  const completeButton = runner.querySelector('.complete-run');
  completeButton.disabled = checkedCount !== total;
  completeButton.title = checkedCount === total ? '记录一次完整执行' : '全部步骤打勾后即可完成';
}

function completeSopRun(id) {
  const sop = data.sops.find((item) => item.id === id);
  if (!sop) return;
  if (sop.checkedSteps.length !== sop.steps.length) {
    toast('还有步骤没打勾，先走完再收工');
    return;
  }
  sop.runCount = (sop.runCount || 0) + 1;
  sop.lastCompletedAt = nowIso();
  sop.checkedSteps = [];
  ui.sopOpenId = null;
  commit('sops');
  toast('本次完成，执行次数 +1');
}

function openSopEditor(id, useExample = false) {
  const sop = id ? data.sops.find((item) => item.id === id) : null;
  const preset = useExample ? exampleSop() : null;
  ui.editingSopId = sop ? sop.id : null;
  $('sopForm').reset();
  $('sopFormError').hidden = true;
  $('sopDialogTitle').textContent = sop ? '修改 SOP' : '新建 SOP';
  $('btnSaveSop').textContent = sop ? '保存并升级到 v' + (sop.version + 1) : '保存 SOP';
  $('sopName').value = sop ? sop.name : (preset ? preset.name : '');
  $('sopTrigger').value = sop ? sop.trigger : (preset ? preset.trigger : '');
  $('sopSteps').value = sop ? sop.steps.join('\n') : (preset ? preset.steps.join('\n') : '');
  $('sopDoneWhen').value = sop ? sop.doneWhen : (preset ? preset.doneWhen : '');

  if (typeof sopDialog.showModal === 'function') sopDialog.showModal();
  else sopDialog.setAttribute('open', '');
  setTimeout(() => $('sopName').focus(), 0);
}

function closeSopEditor() {
  ui.editingSopId = null;
  if (typeof sopDialog.close === 'function') sopDialog.close();
  else sopDialog.removeAttribute('open');
}

function showSopFormError(message, focusEl) {
  const errorEl = $('sopFormError');
  errorEl.textContent = message;
  errorEl.hidden = false;
  focusEl.focus();
}

function saveSopFromForm(event) {
  event.preventDefault();
  const name = $('sopName').value.trim();
  const trigger = $('sopTrigger').value.trim();
  const doneWhen = $('sopDoneWhen').value.trim();
  const steps = $('sopSteps').value.split('\n').map((step) => step.trim()).filter(Boolean);

  if (!name) return showSopFormError('先给这张流程卡起个名字。', $('sopName'));
  if (!trigger) return showSopFormError('写一个明确的触发时间或场景。', $('sopTrigger'));
  if (steps.length < 3 || steps.length > 6) {
    return showSopFormError('步骤需要 3–6 行：每行一步，现在写了 ' + steps.length + ' 步。', $('sopSteps'));
  }
  if (!doneWhen) return showSopFormError('补一句完成标准，知道什么时候可以收工。', $('sopDoneWhen'));

  const now = nowIso();
  if (ui.editingSopId) {
    const sop = data.sops.find((item) => item.id === ui.editingSopId);
    if (!sop) return;
    Object.assign(sop, {
      name, trigger, steps, doneWhen,
      version: (sop.version || 1) + 1,
      checkedSteps: [],
      updatedAt: now,
    });
    toast('已保存，流程升级到 v' + sop.version);
  } else {
    data.sops.unshift({
      id: uid(), name, trigger, steps, doneWhen,
      version: 1, runCount: 0, lastCompletedAt: null,
      checkedSteps: [], createdAt: now, updatedAt: now,
    });
    toast('新的 SOP 已建好，接下来照着走');
  }

  commit('sops');
  closeSopEditor();
}

function deleteSop(id) {
  const sop = data.sops.find((item) => item.id === id);
  if (!sop) return;
  if (!confirm('删除「' + sop.name + '」？执行次数也会一起删除，建议先导出备份。')) return;
  data.sops = data.sops.filter((item) => item.id !== id);
  if (ui.sopOpenId === id) ui.sopOpenId = null;
  commit('sops');
  toast('已删除这张 SOP');
}

/* ============================================================
   07 每周复盘
   ============================================================ */

function ensureReview(create) {
  const weekStart = currentWeekBounds().start;
  let review = data.reviews.find((item) => item.weekStart === weekStart);
  if (!review && create) {
    review = {
      weekStart,
      doneSteps: [],
      finding: '',
      adjustment: '',
      sopPick: '',
      updatedAt: null,
    };
    data.reviews.push(review);
  }
  return review;
}

function reviewCount(review) {
  return review ? review.doneSteps.length : 0;
}

function renderReview() {
  const week = currentWeekBounds();
  $('reviewWeekRange').textContent = 'WEEK OF ' + fmtShort(week.start) + ' — ' + fmtShort(week.end) +
    ' / 第 ' + getWeekNumber(parseDateKey(week.start)) + ' 周';
  const review = ensureReview(true);

  REVIEW_STEP_KEYS.forEach((key) => {
    const checkbox = document.querySelector('[data-review-step="' + key + '"]');
    if (checkbox) checkbox.checked = review.doneSteps.includes(key);
  });

  setFieldValue($('reviewFinding'), review.finding);
  setFieldValue($('reviewAdjustment'), review.adjustment);
  $('reviewSopPick').innerHTML = '';
  const none = document.createElement('option');
  none.value = '';
  none.textContent = '先不选';
  $('reviewSopPick').appendChild(none);
  data.sops.forEach((sop) => {
    const option = document.createElement('option');
    option.value = sop.id;
    option.textContent = sop.name + ' · v' + sop.version;
    option.selected = review.sopPick === sop.id;
    $('reviewSopPick').appendChild(option);
  });

  renderReviewSummaries();
  updateReviewProgressUI(review);
  updateReviewUpdatedText(review);
}

function setFieldValue(element, value) {
  if (document.activeElement !== element) element.value = value || '';
}

function renderReviewSummaries() {
  const week = currentWeekBounds();
  const weekRows = weekFinanceRows(week.start);
  const weekExpense = weekFinanceTotal(week.start);
  $('reviewFinanceSummary').textContent = '本周 ' + weekRows.length + ' 笔 · 支出 ' + formatMoney(weekExpense)
    + ' · 剩 ' + formatMoney(WEEKLY_PLAN.total - weekExpense);

  const winCount = data.wins.filter((win) => win.happenedOn >= week.start && win.happenedOn <= week.end).length;
  $('reviewWinSummary').textContent = '本周 ' + winCount + ' 条成功记录';

  $('reviewSopSummary').textContent = '共 ' + data.sops.length + ' 张流程卡';
}

function updateReviewProgressUI(review) {
  const done = reviewCount(review);
  const percent = Math.round(done / REVIEW_STEP_KEYS.length * 100);
  if ($('reviewPercent')) $('reviewPercent').textContent = percent;
  if ($('reviewProgressBar')) $('reviewProgressBar').style.width = percent + '%';
  if ($('reviewView')) {
    const dial = document.querySelector('.review-dial');
    if (dial) dial.style.setProperty('--review-progress', percent);
  }
  const navState = $('navReviewState');
  if (navState) navState.textContent = done + ' / ' + REVIEW_STEP_KEYS.length;
}

function updateReviewUpdatedText(review) {
  $('reviewUpdated').textContent = review && review.updatedAt
    ? '已自动保存 · ' + formatDateTimeShort(review.updatedAt)
    : '改动会自动保存在本地。';
}

function saveReviewField(partial) {
  const review = ensureReview(true);
  Object.assign(review, partial, { updatedAt: nowIso() });
  writeList(STORAGE_KEYS.reviews, data.reviews);
  updateReviewProgressUI(review);
  updateReviewUpdatedText(review);
  renderNav();
}

function queueReviewTextSave(field, value) {
  clearTimeout(ui.reviewSaveTimer);
  ui.reviewSaveTimer = setTimeout(() => {
    saveReviewField({ [field]: value });
  }, 260);
}

/* ============================================================
   全量数据备份 / 恢复
   ============================================================ */

function exportAllData() {
  const payload = {
    app: 'my-life-os',
    format: 'full',
    version: 3,
    exportedAt: nowIso(),
    data: {
      sops: data.sops,
      wins: data.wins,
      tasks: data.tasks,
      finance: data.finance,
      reviews: data.reviews,
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'my-life-os-全量备份-' + todayStr() + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  toast('已导出全部模块的备份');
}

function importAllData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const legacyMap = { sops: 'sops', wins: 'wins' };

      // 兼容 v0.1 / v0.2 的单模块备份
      if (!parsed.data && parsed.module && Array.isArray(parsed.items) && legacyMap[parsed.module]) {
        const moduleName = legacyMap[parsed.module];
        if (moduleName === 'sops') {
          const valid = parsed.items.filter(isValidSop);
          if (!valid.length && parsed.items.length) throw new Error('SOP 数据不完整');
          if (!confirm('这是旧版「个人 SOP」备份。将覆盖当前 SOP，其他模块保留，继续吗？')) return;
          data.sops = valid.map(normalizeSop);
        } else {
          const valid = parsed.items.filter((item) => item && typeof item.text === 'string');
          if (!confirm('这是旧版「成功记录」备份。将覆盖当前成功记录，其他模块保留，继续吗？')) return;
          data.wins = valid.map(normalizeWin);
        }
        writeList(STORAGE_KEYS[moduleName], data[moduleName]);
        showModule(moduleName);
        toast('旧版备份已恢复');
        return;
      }

      const source = parsed && parsed.data;
      if (!source || typeof source !== 'object') throw new Error('不是完整的 my-life-os 备份');

      const next = {
        sops: Array.isArray(source.sops) ? source.sops.filter(isValidSop).map(normalizeSop) : [],
        wins: Array.isArray(source.wins)
          ? source.wins.filter((item) => item && typeof item.text === 'string').map(normalizeWin) : [],
        tasks: Array.isArray(source.tasks)
          ? source.tasks.filter((item) => item && typeof item.text === 'string').map(normalizeTask) : [],
        finance: Array.isArray(source.finance)
          ? source.finance.filter((item) => item && item.description && item.type !== 'income').map(normalizeFinance) : [],
        reviews: Array.isArray(source.reviews)
          ? source.reviews.filter((item) => item && item.weekStart).map(normalizeReview) : [],
      };

      const total = Object.values(next).reduce((sum, list) => sum + list.length, 0);
      if (!confirm('将用备份覆盖当前全部数据，共 ' + total + ' 条记录。建议先导出当前数据，确定继续吗？')) return;

      Object.keys(next).forEach((moduleName) => {
        data[moduleName] = next[moduleName];
        writeList(STORAGE_KEYS[moduleName], data[moduleName]);
      });
      ui.sopOpenId = null;
      ui.financeWeekStart = currentWeekBounds().start;
      showModule('home');
      toast('全部数据已恢复');
    } catch (error) {
      console.warn('导入失败：', error);
      toast('这个文件读不出来，请确认是 my-life-os 的备份');
    }
  };
  reader.onerror = () => toast('文件读取失败，请重新选择');
  reader.readAsText(file);
}

/* ============================================================
   初始化与事件
   ============================================================ */

function initializeData() {
  const storedSops = readList(STORAGE_KEYS.sops);
  if (storedSops === null) {
    data.sops = [exampleSop()];
    writeList(STORAGE_KEYS.sops, data.sops);
  } else {
    data.sops = storedSops.filter(isValidSop).map(normalizeSop);
  }

  data.wins = (readList(STORAGE_KEYS.wins) || [])
    .filter((item) => item && typeof item.text === 'string')
    .map(normalizeWin);
  data.tasks = (readList(STORAGE_KEYS.tasks) || [])
    .filter((item) => item && typeof item.text === 'string')
    .map(normalizeTask);
  data.finance = (readList(STORAGE_KEYS.finance) || [])
    // 财务现在只记支出；旧版留下的「收入」流水不再计入
    .filter((item) => item && item.description && item.type !== 'income')
    .map(normalizeFinance);
  data.reviews = (readList(STORAGE_KEYS.reviews) || [])
    .filter((item) => item && item.weekStart)
    .map(normalizeReview);
}

function initializeForms() {
  const today = todayStr();
  $('inputDate').value = today;
  $('financeDate').value = today;
  ui.financeWeekStart = currentWeekBounds().start;
  if ($('taskWhen')) $('taskWhen').value = '';
}

function bindEvents() {
  document.querySelectorAll('[data-module]').forEach((button) => {
    button.addEventListener('click', () => showModule(button.dataset.module));
  });
  document.querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => showModule(button.dataset.go));
  });

  $('btnExport').addEventListener('click', exportAllData);
  $('btnImport').addEventListener('click', () => $('fileImport').click());
  $('fileImport').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (file) importAllData(file);
    event.target.value = '';
  });

  // 总览
  $('homeTaskForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (createTask($('homeTaskText').value, todayStr())) {
      $('homeTaskText').value = '';
      $('homeTaskText').focus();
      toast('已放进今天');
    }
  });
  $('homeFinanceForm').addEventListener('submit', saveHomeFinance);

  // 任务
  $('taskForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const when = $('taskWhen').value;
    if (createTask($('taskText').value, when)) {
      $('taskText').value = '';
      $('taskWhen').value = '';
      $('taskText').focus();
      toast(when ? '已排进日程' : '已放进收件箱');
    }
  });
  document.querySelectorAll('[data-task-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      ui.taskFilter = button.dataset.taskFilter;
      renderTasks();
    });
  });
  $('taskEditForm').addEventListener('submit', saveTaskEdit);
  $('btnCloseTaskDialog').addEventListener('click', closeTaskEditor);
  $('btnCancelTaskDialog').addEventListener('click', closeTaskEditor);
  taskDialog.addEventListener('click', (event) => {
    if (event.target === taskDialog) closeTaskEditor();
  });

  // 财务
  $('financeForm').addEventListener('submit', saveFinance);
  $('financePrevWeek').addEventListener('click', () => shiftFinanceWeek(-7));
  $('financeNextWeek').addEventListener('click', () => shiftFinanceWeek(7));
  $('financeBackThisWeek').addEventListener('click', backToThisWeek);
  $('financeDesc').addEventListener('input', setFinanceHint);
  $('financePocket').addEventListener('change', setFinanceHint);

  // 成功记录
  $('btnAdd').addEventListener('click', addWin);
  $('inputText').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      addWin();
    }
  });

  // SOP
  $('btnNewSop').addEventListener('click', () => openSopEditor(null));
  $('btnExampleSop').addEventListener('click', () => openSopEditor(null, true));
  $('sopForm').addEventListener('submit', saveSopFromForm);
  $('btnCloseDialog').addEventListener('click', closeSopEditor);
  $('btnCancelDialog').addEventListener('click', closeSopEditor);
  sopDialog.addEventListener('click', (event) => {
    if (event.target === sopDialog) closeSopEditor();
  });

  // 每周复盘
  document.querySelectorAll('[data-review-step]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const review = ensureReview(true);
      const step = checkbox.dataset.reviewStep;
      const steps = new Set(review.doneSteps);
      if (checkbox.checked) steps.add(step);
      else steps.delete(step);
      saveReviewField({ doneSteps: Array.from(steps) });
    });
  });
  $('reviewFinding').addEventListener('input', (event) => {
    queueReviewTextSave('finding', event.target.value);
  });
  $('reviewFinding').addEventListener('change', (event) => {
    clearTimeout(ui.reviewSaveTimer);
    saveReviewField({ finding: event.target.value });
  });
  $('reviewAdjustment').addEventListener('input', (event) => {
    queueReviewTextSave('adjustment', event.target.value);
  });
  $('reviewAdjustment').addEventListener('change', (event) => {
    clearTimeout(ui.reviewSaveTimer);
    saveReviewField({ adjustment: event.target.value });
  });
  $('reviewSopPick').addEventListener('change', (event) => {
    saveReviewField({ sopPick: event.target.value });
  });
}

function init() {
  initializeData();
  initializeForms();
  bindEvents();
  showModule('home');
}

init();
