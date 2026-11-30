import {
  attributes,
  createGame,
  EXHIBIT_LIMIT,
  EXHIBIT_MIN_LEVEL,
  MAX_LEVEL,
} from "./game.js";

const storageKey = "rune-forge-v1";
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function isRune(rune) {
  return (
    rune &&
    isCount(rune.id) &&
    isCount(rune.level) &&
    rune.level <= MAX_LEVEL &&
    (rune.purchasePrice === undefined ||
      (rune.level > 0 &&
        isCount(rune.purchasePrice) &&
        rune.purchasePrice > 0)) &&
    (rune.level === 0
      ? rune.attr === null
      : isCount(rune.attr) && rune.attr < attributes.length)
  );
}

function isGame(game) {
  if (
    !game ||
    !isCount(game.currency) ||
    !isCount(game.nextId) ||
    !isCount(game.books?.protect) ||
    !isCount(game.books?.luck)
  )
    return false;
  if (!Array.isArray(game.runes) || !game.runes.every(isRune)) return false;

  const ownedIds = new Set(game.runes.map((rune) => rune.id));
  if (
    ownedIds.size !== game.runes.length ||
    !ownedIds.has(game.selected) ||
    game.runes.some((rune) => rune.id >= game.nextId)
  )
    return false;
  if (
    !Array.isArray(game.exhibits) ||
    game.exhibits.length > EXHIBIT_LIMIT ||
    !game.exhibits.every(
      (entry) =>
        entry &&
        ownedIds.has(entry.runeId) &&
        isRune(entry.rune) &&
        entry.rune.id === entry.runeId &&
        entry.rune.level >= EXHIBIT_MIN_LEVEL &&
        typeof entry.comment === "string" &&
        entry.comment.length <= 180,
    ) ||
    new Set(game.exhibits.map((entry) => entry.runeId)).size !==
      game.exhibits.length
  )
    return false;
  return (
    Array.isArray(game.history) &&
    game.history.length <= 30 &&
    game.history.every(
      (entry) =>
        entry &&
        typeof entry.message === "string" &&
        ["good", "bad", "crit", ""].includes(entry.tone) &&
        isCount(entry.time) &&
        Number.isFinite(new Date(entry.time).getTime()),
    )
  );
}

export function loadGame() {
  try {
    const savedGame = JSON.parse(localStorage.getItem(storageKey));
    if (isGame(savedGame)) return savedGame;
  } catch {
    // A blocked or damaged local save should still let the game start.
  }
  return createGame();
}

export function saveGame(game) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(game));
  } catch {
    // Keep the current session playable when browser storage is unavailable.
  }
}
