import type { ItemDef } from './types';

export const ITEMS: ItemDef[] = [
  // PASSIVE - Common
  { id: 'magnet', name: 'Магнит', description: 'Новые плитки чаще появляются рядом с вашими крупными числами.', rarity: 'common', type: 'passive', icon: '🧲' },
  { id: 'lucky_coin', name: 'Удачная монета', description: 'Повышает шанс появления редких сундуков.', rarity: 'common', type: 'passive', icon: '🪙' },
  { id: 'math_genius', name: 'Математический гений', description: 'Чаще появляются плитки 4 и 8 вместо 2.', rarity: 'common', type: 'passive', icon: '🧠' },
  { id: 'clover', name: 'Клевер', description: 'Сундуки появляются немного чаще.', rarity: 'common', type: 'passive', icon: '🍀' },
  { id: 'battery', name: 'Батарейка', description: 'Создание числа 128 даёт +1 ход (один раз за уровень).', rarity: 'common', type: 'passive', icon: '🔋' },

  // PASSIVE - Rare
  { id: 'golden_cube', name: 'Золотой куб', description: 'Увеличивает получаемое золото на 25%.', rarity: 'rare', type: 'passive', icon: '🟨' },
  { id: 'doubler', name: 'Двойник', description: '10% шанс при слиянии создать дополнительную плитку того же значения.', rarity: 'rare', type: 'passive', icon: '👥' },
  { id: 'slower', name: 'Замедлитель', description: 'Опасные клетки появляются реже.', rarity: 'rare', type: 'passive', icon: '⏳' },
  { id: 'calculator', name: 'Калькулятор', description: 'Каждое 5-е слияние не тратит ход.', rarity: 'rare', type: 'passive', icon: '🧮' },
  { id: 'clock', name: 'Часы', description: 'Даёт +3 хода в начале каждого уровня.', rarity: 'rare', type: 'passive', icon: '⏰' },

  // PASSIVE - Epic
  { id: 'cursed_crown', name: 'Проклятая корона', description: 'Награды лучше, но на уровнях на 2 хода меньше.', rarity: 'epic', type: 'passive', icon: '👑' },
  { id: 'black_hole', name: 'Чёрная дыра', description: 'Каждые 8 ходов уничтожает случайную мелкую плитку и даёт +1 золото.', rarity: 'epic', type: 'passive', icon: '🕳️' },
  { id: 'golden_heart', name: 'Золотое сердце', description: 'Один раз за забег спасает от поражения, давая +5 ходов.', rarity: 'epic', type: 'passive', icon: '💛' },

  // PASSIVE - Legendary
  { id: 'infinity', name: 'Бесконечность', description: '5% шанс, что слияние не потратит ход и удвоит награду золота за уровень.', rarity: 'legendary', type: 'passive', icon: '♾️' },
  { id: 'chaos_heart', name: 'Сердце хаоса', description: 'В начале уровня даёт случайный сильный бафф и +1 легендарный шанс сундука.', rarity: 'legendary', type: 'passive', icon: '💜' },

  // ACTIVE - Common/Rare/Epic/Legendary
  { id: 'rewind', name: 'Перемотка', description: 'Отменяет последнее действие.', rarity: 'rare', type: 'active', cooldown: 6, icon: '⏪' },
  { id: 'magic_blast', name: 'Магический взрыв', description: 'Уничтожает до 3 случайных плиток малого значения.', rarity: 'common', type: 'active', cooldown: 5, icon: '💥' },
  { id: 'doubler_active', name: 'Удвоитель', description: 'Удваивает выбранную плитку (клик по плитке после активации).', rarity: 'rare', type: 'active', cooldown: 5, icon: '✨' },
  { id: 'shuffle', name: 'Перестановка', description: 'Перемешивает все плитки на поле.', rarity: 'common', type: 'active', cooldown: 6, icon: '🔀' },
  { id: 'freeze', name: 'Заморозка', description: 'Следующие 3 хода не появляются опасные клетки.', rarity: 'rare', type: 'active', cooldown: 7, icon: '❄️' },
  { id: 'alchemy', name: 'Алхимия', description: 'Превращает 2 случайные плитки в плитки вдвое большего значения.', rarity: 'epic', type: 'active', cooldown: 6, icon: '⚗️' },
  { id: 'teleport', name: 'Телепортация', description: 'Перемещает случайную плитку в случайную свободную клетку (быстрый спасательный ход).', rarity: 'common', type: 'active', cooldown: 4, icon: '🌀' },
  { id: 'golden_touch', name: 'Золотое касание', description: 'Следующий открытый сундук даст двойную награду.', rarity: 'epic', type: 'active', cooldown: 8, icon: '🖐️' },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map(i => [i.id, i]));

export function getItem(id: string): ItemDef {
  const it = ITEM_MAP[id];
  if (!it) throw new Error(`Unknown item: ${id}`);
  return it;
}
