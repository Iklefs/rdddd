export const MAX_LEVEL = 20;
export const EXHIBIT_MIN_LEVEL = 10;
export const EXHIBIT_LIMIT = 9;
export const BOOK_QUANTITIES = [1, 5, 10, 20];
export const ETHER_ATTRIBUTE = 7;
export const DRAGON_ATTRIBUTE = 8;

export const attributes = [
  { name: "불", color: "#f3766b", weight: 15 },
  { name: "물", color: "#5ca9e8", weight: 15 },
  { name: "바람", color: "#72c78d", weight: 15 },
  { name: "전기", color: "#b18bea", weight: 15 },
  { name: "땅", color: "#df9a4b", weight: 15 },
  { name: "빛", color: "#f1d36b", weight: 10 },
  { name: "어둠", color: "#969daf", weight: 10 },
  { name: "에테르", color: "#e8a6ef", weight: 5 },
  { name: "용", color: "#8f2638", textColor: "#f08b98", weight: 0 },
];

export const items = [
  {
    id: "protect",
    name: "수호의 서",
    description:
      "파괴를 막을 때 +0~9강은 1개, +10~14강은 2개, +15강부터는 3개를 소모합니다.",
    price: 900,
  },
  {
    id: "luck",
    name: "행운의 서",
    description:
      "성공과 크리티컬 확률을 합계 100%까지 두 배로 높입니다. 적용 후 확률은 단조대에 표시됩니다.",
    price: 500,
  },
  {
    id: "rune1",
    name: "무너진 룬",
    description: "무작위 속성을 지닌 +1강 룬을 얻습니다.",
    price: 100,
    level: 1,
  },
  {
    id: "rune5",
    name: "정제된 룬",
    description: "무작위 속성을 지닌 +5강 룬을 얻습니다.",
    price: 1000,
    level: 5,
  },
  {
    id: "rune10",
    name: "달빛 관측 카드",
    description: "무작위 속성을 지닌 +10강 룬을 얻습니다.",
    price: 15000,
    level: 10,
  },
  {
    id: "dragon",
    name: "용등 개화",
    description: "검붉은 용 속성의 +1강 룬을 개화합니다.",
    price: 30000,
    level: 1,
    attr: DRAGON_ATTRIBUTE,
  },
];

export const starterRune = items[2];

const rates = [
  [85, 5, 10, 0],
  [80, 5, 15, 0],
  [75, 5, 20, 0],
  [70, 5, 25, 0],
  [65, 5, 30, 0],
  [60, 5, 30, 5],
  [55, 5, 30, 10],
  [50, 5, 30, 15],
  [45, 5, 30, 20],
  [40, 0, 35, 25],
  [35, 0, 35, 30],
  [30, 0, 35, 35],
  [25, 0, 35, 40],
  [20, 0, 35, 45],
  [15, 0, 35, 50],
  [12, 0, 33, 55],
  [10, 0, 30, 60],
  [8, 0, 27, 65],
  [5, 0, 25, 70],
  [5, 0, 25, 70],
];

export function createGame() {
  return {
    currency: 2500,
    nextId: 3,
    selected: 1,
    books: { protect: 0, luck: 0 },
    runes: [
      { id: 1, level: 0, attr: null },
      { id: 2, level: 0, attr: null },
    ],
    exhibits: [],
    history: [],
  };
}

export function currentRune(game) {
  return game.runes.find((rune) => rune.id === game.selected);
}

export function runeName(level) {
  if (level >= 20) return "성좌의 룬";
  if (level >= 15) return "각성 육각 룬";
  if (level >= 10) return "광휘의 원 룬";
  if (level >= 5) return "각인된 룬";
  return level ? "깨어난 돌" : "무명의 돌";
}

function pickAttribute(random) {
  const roll = random() * 100;
  let total = 0;
  return attributes.findIndex(({ weight }) => {
    total += weight;
    return roll < total;
  });
}

function addRune(game, level, attr) {
  const rune = { id: game.nextId++, level, attr };
  game.runes.push(rune);
  game.selected = rune.id;
  return rune;
}

function removeRune(game, rune) {
  const replacement = game.runes.find((other) => other.id !== rune.id);
  const wasExhibited = game.exhibits.some((entry) => entry.runeId === rune.id);
  game.runes = game.runes.filter((other) => other.id !== rune.id);
  game.exhibits = game.exhibits.filter((entry) => entry.runeId !== rune.id);
  if (replacement) game.selected = replacement.id;
  else addRune(game, 0, null);
  return { wasExhibited, receivedReplacement: !replacement };
}

export function enhancementCost(level) {
  return Math.round(50 * 1.3 ** level);
}

export function protectionCost(level) {
  if (level >= 15) return 3;
  return level >= 10 ? 2 : 1;
}

export function salePrice(rune) {
  if (!rune.level) return 0;
  const multiplier = [ETHER_ATTRIBUTE, DRAGON_ATTRIBUTE].includes(rune.attr)
    ? 2
    : [5, 6].includes(rune.attr)
      ? 1.4
      : 1;
  const value = Math.round(150 * 1.5 ** (rune.level - 1) * multiplier);
  return rune.purchasePrice
    ? Math.min(value, Math.floor(rune.purchasePrice * 0.8))
    : value;
}

export function enhancementRates(level, useLuck = false) {
  const [success, critical, failure, destroy] = rates[level];
  if (!useLuck) return { success, critical, failure, destroy };
  const winningChance = success + critical;
  const boostedChance = Math.min(100, winningChance * 2);
  const winningScale = boostedChance / winningChance;
  const losingScale = (100 - boostedChance) / (failure + destroy);
  return {
    success: success * winningScale,
    critical: critical * winningScale,
    failure: failure * losingScale,
    destroy: destroy * losingScale,
  };
}

export function enhanceRune(
  game,
  { useLuck = false, useProtection = false, random = Math.random } = {},
) {
  const rune = currentRune(game);
  const level = rune.level;
  const price = enhancementCost(level);
  if (level >= MAX_LEVEL || game.currency < price) return null;

  game.currency -= price;
  const applyLuck = useLuck && game.books.luck > 0;
  if (applyLuck) game.books.luck--;
  const chances = enhancementRates(level, applyLuck);
  const roll = random() * 100;
  const success = roll < chances.success;
  const critical = !success && roll < chances.success + chances.critical;
  const failureThreshold = chances.destroy === 0 ? 100 : 100 - chances.destroy;

  if (success || critical) {
    rune.level = Math.min(MAX_LEVEL, level + (critical ? 2 : 1));
    rune.attr ??= pickAttribute(random);
    delete rune.purchasePrice;
    return { kind: critical ? "critical" : "success", level: rune.level };
  }
  if (roll < failureThreshold) return { kind: "failure", level };
  const protectionUsed = protectionCost(level);
  if (useProtection && game.books.protect >= protectionUsed) {
    game.books.protect -= protectionUsed;
    return { kind: "protected", level, protectionUsed };
  }
  return { kind: "destroy", level, ...removeRune(game, rune) };
}

export function sellRune(game) {
  const rune = currentRune(game);
  const price = salePrice(rune);
  if (!price) return null;
  game.currency += price;
  return { level: rune.level, price, ...removeRune(game, rune) };
}

export function itemPrice(item, quantity) {
  return Math.round(item.price * quantity * (quantity === 1 ? 1 : 0.9));
}

export function purchaseItem(game, item, quantity = 1) {
  if (item.level ? quantity !== 1 : !BOOK_QUANTITIES.includes(quantity))
    return false;
  const price = itemPrice(item, quantity);
  if (game.currency < price) return false;
  game.currency -= price;
  if (item.level) {
    const rune = addRune(
      game,
      item.level,
      item.attr ?? pickAttribute(Math.random),
    );
    rune.purchasePrice = price;
  } else {
    game.books[item.id] += quantity;
  }
  return true;
}

export function restoreForgeAccess(game) {
  const shortfall = enhancementCost(0) - game.currency;
  if (shortfall <= 0 || game.runes.some((rune) => rune.level > 0)) return 0;
  game.currency += shortfall;
  return shortfall;
}
