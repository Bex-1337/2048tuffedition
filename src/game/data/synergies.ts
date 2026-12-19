import type { SynergyDef, AchievementDef } from './types';

export const SYNERGIES: SynergyDef[] = [
  {
    id: 'magnet_coin',
    name: 'Магнитное поле удачи',
    description: 'Магнит + Удачная монета: редкие сундуки появляются заметно чаще.',
    requires: ['magnet', 'lucky_coin'],
    effectId: 'synergy_luck_magnet',
  },
  {
    id: 'doubler_genius',
    name: 'Двойная теория',
    description: 'Двойник + Математический гений: шанс бесплатной дополнительной плитки выше.',
    requires: ['doubler', 'math_genius'],
    effectId: 'synergy_double_genius',
  },
  {
    id: 'crown_cube',
    name: 'Золотая жадность',
    description: 'Проклятая корона + Золотой куб: ещё больше золота, но на 1 ход меньше.',
    requires: ['cursed_crown', 'golden_cube'],
    effectId: 'synergy_greed',
  },
  {
    id: 'hole_doubler',
    name: 'Гравитационный рывок',
    description: 'Чёрная дыра + Удвоитель: активный Удвоитель перезаряжается быстрее.',
    requires: ['black_hole', 'doubler_active'],
    effectId: 'synergy_gravity',
  },
  {
    id: 'battery_clock',
    name: 'Лишний цикл',
    description: 'Батарейка + Часы: +1 дополнительный ход в начале уровня.',
    requires: ['battery', 'clock'],
    effectId: 'synergy_extra_move',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_legendary', name: 'Легенда', description: 'Открыть легендарный сундук.', check: (_m, _r, s) => (s as any).legendaryOpened === true },
  { id: 'ten_items', name: 'Коллекционер', description: 'Получить 10 предметов за один забег.', check: (_m, r) => r.itemsGained >= 10 },
  { id: 'reach_2048', name: '2048!', description: 'Создать плитку 2048.', check: (_m, r) => r.maxTile >= 2048 },
  { id: 'ante_5', name: 'Глубоко', description: 'Достичь Ante 5.', check: (_m, _r, s) => s.ante >= 5 },
  { id: 'five_synergies', name: 'Синергетик', description: 'Собрать 5 синергий за один забег.', check: (_m, r) => r.synergiesFound >= 5 },
  { id: 'chest_master', name: 'Охотник за сундуками', description: 'Открыть 15 сундуков за забег.', check: (_m, r) => r.chestsOpened >= 15 },
];
