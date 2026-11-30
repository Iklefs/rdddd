import assert from "node:assert/strict";
import test from "node:test";
import {
  attributes,
  createGame,
  currentRune,
  DRAGON_ATTRIBUTE,
  enhanceRune,
  enhancementCost,
  enhancementRates,
  itemPrice,
  items,
  MAX_LEVEL,
  protectionCost,
  purchaseItem,
  restoreForgeAccess,
  salePrice,
  sellRune,
} from "../src/game.js";

function gameAt(level, attr = level ? 0 : null) {
  const game = createGame();
  Object.assign(currentRune(game), { level, attr });
  game.currency = 50_000;
  return game;
}

test("every enhancement step including +19 uses a complete probability table", () => {
  for (let level = 0; level < MAX_LEVEL; level++) {
    for (const useLuck of [false, true]) {
      const chances = Object.values(enhancementRates(level, useLuck));
      assert.ok(chances.every((chance) => chance >= 0 && chance <= 100));
      assert.ok(
        Math.abs(chances.reduce((sum, chance) => sum + chance, 0) - 100) <
          1e-10,
      );
    }
  }
  const game = gameAt(19);
  assert.deepEqual(enhanceRune(game, { random: () => 0.01 }), {
    kind: "success",
    level: 20,
  });
  assert.equal(game.currency, 50_000 - enhancementCost(19));
  assert.equal(enhanceRune(game), null);
  assert.equal(game.currency, 50_000 - enhancementCost(19));
});

test("luck is capped at 100% and only spent by an armed enhancement", () => {
  assert.deepEqual(enhancementRates(8, true), {
    success: 90,
    critical: 10,
    failure: 0,
    destroy: 0,
  });
  assert.deepEqual(enhancementRates(15, true), {
    success: 24,
    critical: 0,
    failure: 28.5,
    destroy: 47.5,
  });

  const game = gameAt(8);
  game.books.luck = 2;
  assert.equal(enhanceRune(game, { random: () => 0.1 }).kind, "success");
  assert.equal(game.books.luck, 2);
  assert.equal(
    enhanceRune(game, { useLuck: true, random: () => 0.6 }).kind,
    "success",
  );
  assert.equal(game.books.luck, 1);
});

test("protection consumes only the tier's required books when it prevents destruction", () => {
  for (const [level, required] of [
    [9, 1],
    [10, 2],
    [14, 2],
    [15, 3],
    [19, 3],
  ]) {
    assert.equal(protectionCost(level), required);
    const game = gameAt(level);
    game.books.protect = required;
    const { success, critical, failure } = enhancementRates(level);
    const failureRoll = (success + critical + failure / 2) / 100;
    assert.equal(
      enhanceRune(game, { useProtection: true, random: () => failureRoll })
        .kind,
      "failure",
    );
    assert.equal(game.books.protect, required);
  }
  const game = gameAt(15);
  game.books.protect = 3;
  assert.deepEqual(
    enhanceRune(game, { useProtection: true, random: () => 0.99 }),
    { kind: "protected", level: 15, protectionUsed: 3 },
  );
  assert.equal(game.books.protect, 0);
  assert.equal(currentRune(game).level, 15);
  game.books.protect = 2;
  assert.equal(
    enhanceRune(game, { useProtection: true, random: () => 0.99 }).kind,
    "destroy",
  );
  assert.equal(game.books.protect, 2);
});

test("the fire attribute stays fixed on success and critical upgrades", () => {
  const success = gameAt(1);
  enhanceRune(success, { random: () => 0.75 });
  assert.deepEqual(currentRune(success), { id: 1, level: 2, attr: 0 });
  const critical = gameAt(1);
  enhanceRune(critical, { random: () => 0.83 });
  assert.deepEqual(currentRune(critical), { id: 1, level: 3, attr: 0 });
});

test("dragon is shop-exclusive and its opening cost and resale multiplier are applied", () => {
  assert.equal(attributes[DRAGON_ATTRIBUTE].weight, 0);
  const dragon = items.find((item) => item.id === "dragon");
  const game = createGame();
  assert.equal(purchaseItem(game, dragon), false);
  assert.equal(game.currency, 2500);
  game.currency = 30_000;
  assert.equal(purchaseItem(game, dragon), true);
  assert.equal(game.currency, 0);
  assert.deepEqual(currentRune(game), {
    id: 3,
    level: 1,
    attr: DRAGON_ATTRIBUTE,
    purchasePrice: 30_000,
  });
  assert.equal(salePrice(currentRune(game)), 300);
});

test("the bundle price and the deduction use the same discount", () => {
  const luck = items.find((item) => item.id === "luck");
  const game = createGame();
  assert.equal(itemPrice(luck, 5), 2250);
  assert.equal(purchaseItem(game, luck, 5), true);
  assert.equal(game.books.luck, 5);
  assert.equal(game.currency, 250);
  assert.equal(purchaseItem(game, luck, -1), false);
  assert.equal(game.currency, 250);
});

test("purchased runes cannot generate instant profit and successful enhancement lifts the cap", () => {
  for (const item of items.filter((item) => item.level)) {
    attributes.forEach((_, attr) => {
      const rune = { level: item.level, attr, purchasePrice: item.price };
      assert.ok(salePrice(rune) < item.price);
    });
  }
  const starter = items.find((item) => item.id === "rune1");
  const game = createGame();
  assert.equal(purchaseItem(game, starter), true);
  assert.equal(salePrice(currentRune(game)), 80);
  assert.equal(enhanceRune(game, { random: () => 0.01 }).kind, "success");
  assert.equal(currentRune(game).purchasePrice, undefined);
  assert.ok(salePrice(currentRune(game)) >= 225);
});

test("a stalled forge receives only the shortfall for one +0 enhancement", () => {
  const game = createGame();
  game.currency = 21;
  assert.equal(restoreForgeAccess(game), 29);
  assert.equal(game.currency, 50);
  assert.equal(restoreForgeAccess(game), 0);
  assert.equal(enhanceRune(game, { random: () => 0.95 }).kind, "failure");
  assert.equal(restoreForgeAccess(game), 50);
  assert.equal(enhanceRune(game, { random: () => 0.01 }).kind, "success");
  assert.equal(restoreForgeAccess(game), 0);
});

test("a sold or destroyed rune leaves its exhibit and the final rune is replaced immediately", () => {
  for (const remove of [
    sellRune,
    (game) => enhanceRune(game, { random: () => 0.99 }),
  ]) {
    const game = gameAt(10);
    game.runes.pop();
    game.exhibits.push({
      runeId: 1,
      rune: { ...currentRune(game) },
      comment: "기록",
    });
    const outcome = remove(game);
    assert.equal(outcome.wasExhibited, true);
    assert.equal(outcome.receivedReplacement, true);
    assert.deepEqual(game.exhibits, []);
    assert.deepEqual(currentRune(game), { id: 3, level: 0, attr: null });
  }
});
