import type { CalendarEvent, ThemeColorKey, ThemeConfig, ThemeIconKey } from '../types';

export interface ColorPalettePreset {
  key: ThemeColorKey;
  name: string;
  color: string;
  softBg: string;
  gradient: string;
}

export const VELVET_PALETTE: Record<ThemeColorKey, ColorPalettePreset> = {
  crimson: {
    key: 'crimson',
    name: 'Алый бархат',
    color: '#e85676',
    softBg: 'rgba(232, 86, 118, 0.15)',
    gradient: 'linear-gradient(135deg, #3f1122 0%, #1d0b13 55%, #12080d 100%)',
  },
  ruby: {
    key: 'ruby',
    name: 'Тёмный рубин',
    color: '#d9489b',
    softBg: 'rgba(217, 72, 155, 0.15)',
    gradient: 'linear-gradient(135deg, #39112d 0%, #1b0b19 55%, #110810 100%)',
  },
  orchid: {
    key: 'orchid',
    name: 'Орхидея',
    color: '#ba82eb',
    softBg: 'rgba(186, 130, 235, 0.15)',
    gradient: 'linear-gradient(135deg, #2b163d 0%, #170e22 55%, #100a15 100%)',
  },
  amber: {
    key: 'amber',
    name: 'Тёплое золото',
    color: '#e5b36b',
    softBg: 'rgba(229, 179, 107, 0.15)',
    gradient: 'linear-gradient(135deg, #352312 0%, #1c130c 55%, #120c09 100%)',
  },
  coral: {
    key: 'coral',
    name: 'Коралл',
    color: '#ec8265',
    softBg: 'rgba(236, 130, 101, 0.15)',
    gradient: 'linear-gradient(135deg, #3b1a15 0%, #1f100f 55%, #130b0b 100%)',
  },
  bronze: {
    key: 'bronze',
    name: 'Медовая бронза',
    color: '#d69e66',
    softBg: 'rgba(214, 158, 102, 0.15)',
    gradient: 'linear-gradient(135deg, #312014 0%, #1a120d 55%, #110c09 100%)',
  },
  terracotta: {
    key: 'terracotta',
    name: 'Розовая глина',
    color: '#e3969c',
    softBg: 'rgba(227, 150, 156, 0.15)',
    gradient: 'linear-gradient(135deg, #361c21 0%, #1c1013 55%, #120a0c 100%)',
  },
  plum: {
    key: 'plum',
    name: 'Слива и индиго',
    color: '#938be8',
    softBg: 'rgba(147, 139, 232, 0.15)',
    gradient: 'linear-gradient(135deg, #211c3d 0%, #131022 55%, #0c0b15 100%)',
  },
  emerald: {
    key: 'emerald',
    name: 'Ночной нефрит',
    color: '#6dc7a6',
    softBg: 'rgba(109, 199, 166, 0.15)',
    gradient: 'linear-gradient(135deg, #122f26 0%, #0c1b16 55%, #08110e 100%)',
  },
  sapphire: {
    key: 'sapphire',
    name: 'Сапфир',
    color: '#6eaee6',
    softBg: 'rgba(110, 174, 230, 0.15)',
    gradient: 'linear-gradient(135deg, #13263a 0%, #0d1620 55%, #090e14 100%)',
  },
};

export const COLOR_PRESET_LIST: ColorPalettePreset[] = Object.values(VELVET_PALETTE);

export const ICON_KEY_LIST: ThemeIconKey[] = [
  'flame',
  'link',
  'sparkles',
  'book',
  'heart',
  'dice',
  'palette',
  'users',
  'film',
  'music',
  'wine',
  'moon',
];

export const DEFAULT_THEMES: ThemeConfig[] = [
  {
    id: 'party',
    label: 'Вечеринки',
    shortLabel: 'Вечеринка',
    colorKey: 'crimson',
    iconKey: 'flame',
    keywords: [
      'вечеринк',
      'kinky night',
      'бдсм бал',
      'punk night',
      'true blood',
      'новогодняя ночь',
      'хогвартс',
      'шалость',
      'горячая ночь',
      'поли-вписка',
      'рагнарек',
      'ночь поцелуев',
      'dopamine',
      'кино-ночь',
      'ночь уютного кино',
    ],
  },
  {
    id: 'bdsm',
    label: 'БДСМ и Кинки',
    shortLabel: 'БДСМ',
    colorKey: 'ruby',
    iconKey: 'link',
    keywords: [
      'бдсм',
      'шибари',
      'бондаж',
      'фемдом',
      'домина',
      'доминирован',
      'флагелляц',
      'футфетиш',
      'фетиш',
      'кнут',
      'грех',
      'kinky',
      'waxplay',
    ],
  },
  {
    id: 'body',
    label: 'Телеска и Массаж',
    shortLabel: 'Телеска',
    colorKey: 'orchid',
    iconKey: 'sparkles',
    keywords: [
      'массаж',
      'телесн',
      'праймал',
      'тантр',
      'терапия движением',
      'сенсориум',
      'расслаблен',
      'спарринг',
      'объяти',
      'тактильн',
      'tactile',
    ],
  },
  {
    id: 'lecture',
    label: 'Лекции и Психология',
    shortLabel: 'Лекторий',
    colorKey: 'amber',
    iconKey: 'book',
    keywords: [
      'лекци',
      'сенспросвет',
      'просвет',
      'психолог',
      'проявленность',
      'полиамори',
      'swing',
      'свинг',
      'зависимост',
      'дискусси',
    ],
  },
  {
    id: 'dating',
    label: 'Знакомства',
    shortLabel: 'Знакомства',
    colorKey: 'coral',
    iconKey: 'heart',
    keywords: ['знакомств', 'dating', 'дейтинг', 'флирт', 'свидан'],
  },
  {
    id: 'games',
    label: 'Игры и Чилл',
    shortLabel: 'Игры и чилл',
    colorKey: 'bronze',
    iconKey: 'dice',
    keywords: [
      'бункер',
      'игротека',
      'эротическая игра',
      'настолк',
      'hookah',
      'кальян',
      'квартирник',
      'неловкост',
      'кино',
      'сладости',
    ],
  },
  {
    id: 'art',
    label: 'Творчество и Арт',
    shortLabel: 'Арт',
    colorKey: 'terracotta',
    iconKey: 'palette',
    keywords: ['фотоарт', 'арт-ню', 'наброск', 'творческ', 'обнажени', 'рисовани', 'театр'],
  },
  {
    id: 'gender',
    label: 'Девичники / Мужской клуб',
    shortLabel: 'Закрытый круг',
    colorKey: 'plum',
    iconKey: 'users',
    keywords: ['девичник', 'для девушек', 'пацанов', 'бастион', 'bastión', 'мужской клуб'],
  },
];

export interface ResolvedThemeMeta extends ThemeConfig {
  color: string;
  softBg: string;
  gradient: string;
}

export function resolveThemeMeta(
  themeId: string | undefined,
  themesList: ThemeConfig[] = DEFAULT_THEMES
): ResolvedThemeMeta {
  const active = themesList.length > 0 ? themesList : DEFAULT_THEMES;
  const found = active.find((t) => t.id === themeId) ?? active[0] ?? DEFAULT_THEMES[0];
  const palette = VELVET_PALETTE[found.colorKey] ?? VELVET_PALETTE.amber;
  return {
    ...found,
    color: palette.color,
    softBg: palette.softBg,
    gradient: palette.gradient,
  };
}

export function getEventThemeIds(ev: CalendarEvent, themesList: ThemeConfig[]): string[] {
  const validIds = new Set(themesList.map((t) => t.id));
  if (Array.isArray(ev.themes) && ev.themes.length > 0) {
    const filtered = ev.themes.filter((id) => validIds.has(id));
    if (filtered.length > 0) return filtered.slice(0, 3);
  }
  if (ev.category && validIds.has(ev.category)) {
    return [ev.category];
  }
  return [themesList[0]?.id || 'party'];
}

export function eventMatchesTheme(
  ev: CalendarEvent,
  themeId: string,
  themesList: ThemeConfig[]
): boolean {
  return getEventThemeIds(ev, themesList).includes(themeId);
}

export function extractTelegramPostRef(postUrl: string | null | undefined): string | null {
  if (!postUrl) return null;
  const m = postUrl.match(/https?:\/\/t\.me\/([A-Za-z0-9_]{3,40}\/\d{1,10})(?:[/?#]|$)/i);
  if (!m) return null;
  const ref = m[1];
  if (ref.toLowerCase().startsWith('s/')) return null;
  return ref;
}
