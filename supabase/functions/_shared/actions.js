import {
  currentRune,
  enhanceRune,
  EXHIBIT_LIMIT,
  EXHIBIT_MIN_LEVEL,
  itemPrice,
  items,
  purchaseItem,
  restoreForgeAccess,
  sellRune,
} from "./game.js";

const catalog = new Map(items.map((item) => [item.id, item]));
const format = new Intl.NumberFormat("ko-KR");
const fmt = (number) => format.format(number);

function record(game, message, tone = "") {
  game.history.unshift({ message, tone, time: Date.now() });
  game.history.length = Math.min(game.history.length, 30);
}

function removalDetails(message, outcome) {
  return [
    message,
    outcome.wasExhibited && "전시에서도 철회했습니다.",
    outcome.receivedReplacement && "무명의 돌을 지급했습니다.",
  ]
    .filter(Boolean)
    .join(" ");
}

function performEnhancement(game, action, random) {
  if (game.selected !== action.runeId) return null;
  const outcome = enhanceRune(game, {
    useLuck: action.useLuck === true,
    useProtection: action.useProtection === true,
    random,
  });
  if (!outcome) return null;
  const { kind, level } = outcome;
  const [label, tone, message] = {
    success: ["성공!", "good", `+${level} 강화 성공!`],
    critical: ["크리티컬!", "crit", `크리티컬! +${level} 룬 획득`],
    failure: ["실패", "bad", `강화 실패. +${level} 유지`],
    protected: [
      "수호 발동!",
      "good",
      `수호의 서 ${outcome.protectionUsed}개가 룬 파괴를 막았습니다.`,
    ],
    destroy: ["파괴", "boom", `+${level} 룬이 파괴되었습니다.`],
  }[kind];
  const details = removalDetails(message, outcome);
  record(game, details, kind === "destroy" ? "bad" : tone);
  return {
    message: details,
    best: kind === "success" || kind === "critical" ? level : 0,
    effect: { kind, label, tone },
  };
}

function performAction(game, action, random) {
  switch (action.type) {
    case "enhance":
      return performEnhancement(game, action, random);
    case "sell": {
      if (game.selected !== action.runeId) return null;
      const outcome = sellRune(game);
      if (!outcome) return null;
      const message = removalDetails(
        `+${outcome.level} 룬을 ${fmt(outcome.price)} 성옥에 판매했습니다.`,
        outcome,
      );
      record(game, message, "good");
      return { message };
    }
    case "buy": {
      const item = catalog.get(action.itemId);
      const quantity = action.quantity;
      if (
        !item ||
        !Number.isInteger(quantity) ||
        !purchaseItem(game, item, quantity, random)
      )
        return null;
      if (item.level) {
        record(
          game,
          item.attr === undefined
            ? `새로운 +${item.level} 룬을 구매했습니다.`
            : "용등 개화로 검붉은 용 속성 룬이 탄생했습니다.",
          "good",
        );
      }
      return {
        message: `${item.name} ${quantity}개 구매 · ${fmt(itemPrice(item, quantity))} 성옥`,
      };
    }
    case "select":
      if (
        action.runeId === game.selected ||
        !game.runes.some((rune) => rune.id === action.runeId)
      )
        return null;
      game.selected = action.runeId;
      return {};
    case "exhibit": {
      const rune = game.runes.find((entry) => entry.id === action.runeId);
      if (
        !rune ||
        rune.level < EXHIBIT_MIN_LEVEL ||
        game.exhibits.length >= EXHIBIT_LIMIT ||
        game.exhibits.some((entry) => entry.runeId === rune.id) ||
        typeof action.comment !== "string" ||
        action.comment.length > 180 ||
        action.comment.includes("\0")
      )
        return null;
      game.exhibits.push({
        runeId: rune.id,
        rune: { ...rune },
        comment: action.comment.trim(),
      });
      return { message: "+10강 이상 룬을 전시했습니다." };
    }
    case "withdraw":
      if (!game.exhibits.some((entry) => entry.runeId === action.runeId))
        return null;
      game.exhibits = game.exhibits.filter(
        (entry) => entry.runeId !== action.runeId,
      );
      return { message: "룬 전시를 철회했습니다." };
    default:
      return null;
  }
}

export function recoverStalledGame(game) {
  const grant = restoreForgeAccess(game);
  if (!grant) return "";
  const message = `단조를 재개할 수 있도록 성옥 ${fmt(grant)}개를 지급했습니다.`;
  record(game, message, "good");
  return message;
}

export function applyGameAction(game, action, random = Math.random) {
  if (!action || typeof action !== "object" || !currentRune(game)) return null;
  const outcome = performAction(game, action, random);
  if (!outcome) return null;
  const recovery = recoverStalledGame(game);
  return {
    ...outcome,
    message: [outcome.message, recovery].filter(Boolean).join(" "),
  };
}
