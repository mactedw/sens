/**
 * Shared SensCafe Velvet Theme Palette, Starter 8 Themes, and Auto-Classifier.
 * Imported by both Node serverless API / parser scripts and Vite frontend.
 */

export const THEME_COLOR_PALETTE = {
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

export const THEME_ICON_KEYS = [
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

export const DEFAULT_THEMES = [
  {
    id: 'party',
    label: 'Вечеринки',
    shortLabel: 'Вечеринка',
    colorKey: 'crimson',
    iconKey: 'flame',
    keywords: [
      'вечеринк',
      'kinky night',
      'pinky night',
      'бдсм бал',
      'punk night',
      'true blood',
      'новогодняя ночь',
      'хогвартс',
      'шалость',
      'горячая ночь',
      'поли-вписка',
      'рагнарек',
      'рагнарёк',
      'ночь поцелуев',
      'dopamine',
      'кино-ночь',
      'ночь уютного кино',
      'чайно-массажная ночь',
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
      'грешн',
      'kinky',
      'waxplay',
      'порк',
      'подчинен',
      'электроплей',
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
      'чувственн',
      'лед и шелк',
      'лёд и шёлк',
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
      'долгосрочных отношени',
      'зависимост',
      'разрушители мифов',
      'поддержать себя',
      'ушли от животных',
      'сосать или не сосать',
      'дискусси',
    ],
  },
  {
    id: 'dating',
    label: 'Знакомства',
    shortLabel: 'Знакомства',
    colorKey: 'coral',
    iconKey: 'heart',
    keywords: [
      'знакомств',
      'dating',
      'дейтинг',
      'флирт',
      'свидан',
      'второго зверя',
    ],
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
      'игры на желание',
      'настолк',
      'hookah',
      'кальян',
      'квартирник',
      'пью пиво',
      'неловкост',
      'хвастовств',
      'свободный вечер',
      'сладости',
      'кино',
      'эрофанты',
      'клубничка',
      'сплетни',
    ],
  },
  {
    id: 'art',
    label: 'Творчество и Арт',
    shortLabel: 'Арт',
    colorKey: 'terracotta',
    iconKey: 'palette',
    keywords: [
      'фотоарт',
      'арт-ню',
      'наброск',
      'творческ',
      'обнажени',
      'рисовани',
      'театр',
      'эстетик',
    ],
  },
  {
    id: 'gender',
    label: 'Девичники / Мужской клуб',
    shortLabel: 'Закрытый круг',
    colorKey: 'plum',
    iconKey: 'users',
    keywords: [
      'девичник',
      'для девушек',
      'пацанов',
      'бастион',
      'бастиóн',
      'bastion',
      'bastión',
      'мужской клуб',
      'женский круг',
    ],
  },
];

/**
 * Classifies an event into 1..3 theme IDs based on the active themes list & keywords.
 */
export function classifyEventThemes(
  { title = '', text = '', tags = [], section = '', sourceChannel = '', timeStart = '' },
  themesList = DEFAULT_THEMES
) {
  const validThemes = Array.isArray(themesList) && themesList.length > 0 ? themesList : DEFAULT_THEMES;
  const titleNorm = String(title).toLowerCase().replace(/ё/g, 'е');
  const isBastionSource = /bastion|бастион|бастиóн/i.test(sourceChannel || '');
  const bodyNorm = `${text} ${(tags || []).join(' ')} ${isBastionSource ? 'bastion' : ''}`
    .toLowerCase()
    .replace(/ё/g, 'е');

  const scores = [];

  for (const theme of validThemes) {
    let score = 0;
    const keywords = Array.isArray(theme.keywords) ? theme.keywords : [];

    for (const rawKw of keywords) {
      const kw = String(rawKw || '').trim().toLowerCase().replace(/ё/g, 'е');
      if (!kw) continue;
      if (titleNorm.includes(kw)) {
        score += 4;
      } else if (bodyNorm.includes(kw)) {
        score += 1.4;
      }
    }

    // Night / flagship boost for 'party'
    const startHour = timeStart ? Number(String(timeStart).slice(0, 2)) : 0;
    if (theme.id === 'party' && (section === 'night' || section === 'main' || startHour >= 22)) {
      score += 3.5;
    }

    if (score > 0) {
      scores.push({ id: theme.id, score });
    }
  }

  scores.sort((a, b) => b.score - a.score);

  if (scores.length === 0) {
    const fallback =
      validThemes.find((t) => t.id === 'games')?.id ||
      validThemes[0]?.id ||
      'party';
    return [fallback];
  }

  // Always include top match; include up to 2 secondary themes only on title match or 2+ body keyword matches (>= 2.6)
  const chosen = [scores[0].id];
  for (let i = 1; i < scores.length && chosen.length < 3; i++) {
    if (scores[i].score >= 2.6) {
      chosen.push(scores[i].id);
    }
  }

  return chosen;
}
