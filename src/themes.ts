export type ThemeKey = 'mint' | 'celadon' | 'glacier' | 'lilac' | 'rose';

export interface ThemeOption {
  key: ThemeKey;
  name: string;
  source: string;
  metaColor: string;
  swatches: [string, string, string, string];
}

export const THEME_STORAGE_KEY = 'mylifeos-theme';

export const THEMES: ThemeOption[] = [
  {
    key: 'mint',
    name: '青瓷薄荷',
    source: '静奢白昼柔光 07 · Mint Porcelain',
    metaColor: '#96ddd0',
    swatches: ['#EAF4F0', '#96DDD0', '#D8EED8', '#0F5C57'],
  },
  {
    key: 'celadon',
    name: '清茶青瓷',
    source: '低饱和彩虹 06 · Celadon Mist',
    metaColor: '#a6c8ae',
    swatches: ['#EAECE6', '#A6C8AE', '#F6D89A', '#2E5D46'],
  },
  {
    key: 'glacier',
    name: '冰川杏光',
    source: '低饱和彩虹 04 · Glacier Apricot',
    metaColor: '#86c4e8',
    swatches: ['#E2ECF4', '#86C4E8', '#FBC890', '#195C7E'],
  },
  {
    key: 'lilac',
    name: '紫藤珍珠',
    source: '低饱和彩虹 05 · Lilac Pearl',
    metaColor: '#b8a6ea',
    swatches: ['#EAE6F4', '#B8A6EA', '#9ED6E6', '#4E418C'],
  },
  {
    key: 'rose',
    name: '玫瑰晨雾',
    source: '静奢白昼柔光 05 · Rosewater Veil',
    metaColor: '#f0b6c6',
    swatches: ['#F6EEF0', '#F0B6C6', '#FAD8C2', '#8A2F4B'],
  },
];

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === 'string' && THEMES.some((theme) => theme.key === value);
}

export function readInitialTheme(): ThemeKey {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeKey(saved)) return saved;
  } catch {
    // 浏览器禁用本地存储时退回默认配色
  }
  return 'mint';
}

export function applyTheme(key: ThemeKey) {
  document.documentElement.dataset.theme = key;
  const theme = THEMES.find((item) => item.key === key);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && theme) meta.setAttribute('content', theme.metaColor);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, key);
  } catch {
    // 仅本次会话生效
  }
}
