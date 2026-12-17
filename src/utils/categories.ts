import type { EventCategory } from '../types';

export interface CategoryMeta {
  id: EventCategory;
  label: string;
  shortLabel: string;
  color: string;
  softBg: string;
  gradient: string;
}

export const CATEGORIES: Record<EventCategory, CategoryMeta> = {
  party: {
    id: 'party',
    label: 'Вечеринки',
    shortLabel: 'Вечеринка',
    color: '#e85676',
    softBg: 'rgba(232, 86, 118, 0.14)',
    gradient: 'linear-gradient(135deg, #3c1120 0%, #1c0b13 55%, #12090d 100%)',
  },
  timecafe: {
    id: 'timecafe',
    label: 'Тайм-кафе',
    shortLabel: 'Тайм-кафе',
    color: '#e5b36b',
    softBg: 'rgba(229, 179, 107, 0.14)',
    gradient: 'linear-gradient(135deg, #332212 0%, #1c130d 55%, #120c0a 100%)',
  },
  practice: {
    id: 'practice',
    label: 'Практики',
    shortLabel: 'Практика',
    color: '#ba82eb',
    softBg: 'rgba(186, 130, 235, 0.14)',
    gradient: 'linear-gradient(135deg, #2b163c 0%, #170e21 55%, #100b15 100%)',
  },
  dating: {
    id: 'dating',
    label: 'Знакомства',
    shortLabel: 'Знакомства',
    color: '#ec8265',
    softBg: 'rgba(236, 130, 101, 0.14)',
    gradient: 'linear-gradient(135deg, #3a1a16 0%, #1f1010 55%, #130b0c 100%)',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = [
  CATEGORIES.party,
  CATEGORIES.timecafe,
  CATEGORIES.practice,
  CATEGORIES.dating,
];
