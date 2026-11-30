import {
  attributes,
  BOOK_QUANTITIES,
  currentRune,
  enhanceRune,
  enhancementCost,
  enhancementRates,
  ETHER_ATTRIBUTE,
  EXHIBIT_LIMIT,
  EXHIBIT_MIN_LEVEL,
  itemPrice,
  items,
  MAX_LEVEL,
  protectionCost,
  purchaseItem,
  restoreForgeAccess,
  runeName,
  salePrice,
  sellRune,
  starterRune,
} from "./game.js";
import { clearEffect, playEffect, runeArt } from "./rune-art.js";
import { loadGame, saveGame } from "./storage.js";

const $ = (id) => document.getElementById(id);
const game = loadGame();
const armedBooks = { protect: false, luck: false };
const shopQuantities = new Map();
const shopItems = new Map(items.map((item) => [item.id, item]));
const numberFormat = new Intl.NumberFormat("ko-KR");
const probabilityFormat = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 2,
});
const timeFormat = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
});
const fmt = (number) => numberFormat.format(number);
const bookKeys = ["protect", "luck"];
const navButtons = document.querySelectorAll(".nav-btn");
let toastTimer;

function announce(message) {
  clearTimeout(toastTimer);
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function record(message, tone = "") {
  game.history.unshift({ message, tone, time: Date.now() });
  game.history.length = Math.min(game.history.length, 30);
}

function resetBooks() {
  for (const key of bookKeys) armedBooks[key] = false;
}

function renderForge({ keepArtwork = false } = {}) {
  const rune = currentRune(game);
  const attribute = attributes[rune.attr];
  const ready = rune.level < MAX_LEVEL;
  const cost = enhancementCost(rune.level);
  const requiredBooks = protectionCost(rune.level);
  const price = salePrice(rune);
  if (!keepArtwork) $("runeArt").innerHTML = runeArt(rune, "forge");

  $("level").textContent = `+${rune.level}`;
  $("runeName").textContent = runeName(rune.level);
  $("attribute").textContent = attribute
    ? `${attribute.name} 속성`
    : "속성 미각성";
  $("attribute").style.color = attribute?.textColor ?? attribute?.color ?? "";
  $("attribute").classList.toggle(
    "attribute-ether",
    rune.attr === ETHER_ATTRIBUTE,
  );
  $("enhanceBtn").disabled = !ready || game.currency < cost;
  $("sellBtn").disabled = price === 0;
  $("salePrice").hidden = price === 0;
  $("salePrice").textContent = `${fmt(price)} 성옥`;
  $("saleNote").hidden = !rune.purchasePrice;
  $("newRune").disabled = game.currency < starterRune.price;
  $("newRunePrice").textContent = `${fmt(starterRune.price)} 성옥`;
  $("cost").textContent = ready
    ? `강화 비용 ${fmt(cost)} 성옥${game.currency < cost ? " · 보유 성옥 부족" : ""}`
    : "최대 강화 단계에 도달했습니다.";

  for (const key of bookKeys) {
    const required = key === "protect" ? requiredBooks : 1;
    $(`${key}Count`).textContent = fmt(game.books[key]);
    $(`${key}Btn`).disabled = !ready || game.books[key] < required;
    $(`${key}Btn`).setAttribute("aria-pressed", String(armedBooks[key]));
  }
  $("protectNeed").textContent = ready ? ` · 필요 ${requiredBooks}개` : "";

  $("probability").hidden = !ready;
  if (!ready) return;

  const chances = enhancementRates(rune.level, armedBooks.luck);
  const outcomes = [
    ["성공", chances.success],
    ["크리티컬", chances.critical],
    ["실패", chances.failure],
  ];
  outcomes.push(
    armedBooks.protect
      ? ["파괴 방어", chances.destroy]
      : ["파괴", chances.destroy],
  );
  $("probGrid").innerHTML = outcomes
    .map(
      ([label, chance]) =>
        `<div><dt>${label}</dt><dd>${probabilityFormat.format(chance)}%</dd></div>`,
    )
    .join("");
  const effects = [
    armedBooks.protect && `수호의 서 적용 · 파괴 시 ${requiredBooks}개 소모`,
    armedBooks.luck && "행운의 서 적용",
  ].filter(Boolean);
  const note = $("probNote");
  note.hidden = effects.length === 0;
  note.textContent = effects.join(" · ");
}

function renderInventory() {
  const inventory = $("inventory");
  const focusedRune = document.activeElement?.dataset.runeId;
  inventory.innerHTML = game.runes
    .map((rune) => {
      const { id, level, attr } = rune;
      const active = id === game.selected;
      const attribute = attributes[attr];
      return `<button class="inv-card${active ? " active" : ""}" type="button" data-rune-id="${id}" aria-pressed="${active}">
      ${runeArt(rune, "inventory")}<b>+${level} 룬</b><small>${attribute ? attribute.name + " 속성" : "미각성"}</small>
    </button>`;
    })
    .join("");
  if (focusedRune) {
    const nextFocus =
      inventory.querySelector(`[data-rune-id="${focusedRune}"]`) ??
      inventory.querySelector('[aria-pressed="true"]');
    nextFocus?.focus({ preventScroll: true });
  }
}

function renderHistory() {
  $("recordEmpty").hidden = game.history.length > 0;
  $("log").replaceChildren(
    ...game.history.map(({ message, tone, time }) => {
      const entry = document.createElement("li");
      const timestamp = document.createElement("time");
      const date = new Date(time);
      timestamp.dateTime = date.toISOString();
      timestamp.textContent = timeFormat.format(date);
      entry.className = tone;
      entry.append(timestamp, ` ${message}`);
      return entry;
    }),
  );
}

function shopQuantity(item) {
  return shopQuantities.get(item.id) ?? 1;
}

function buildShop() {
  $("shopGrid").innerHTML = items
    .map(
      (item) => `
    <article class="panel shop-card" data-item="${item.id}">
      <h2>${item.name}</h2>
      <p>${item.description}</p>
      ${
        item.level
          ? ""
          : `<div class="qty" role="group" aria-label="${item.name} 구매 수량">
        ${BOOK_QUANTITIES.map((quantity) => `<button type="button" data-quantity="${quantity}" aria-pressed="${quantity === 1}">${quantity}개</button>`).join("")}
      </div>`
      }
      <div class="shop-pricing">
        <span class="price"><i class="gem" aria-hidden="true"></i> <span data-price></span> 성옥</span>
        <span class="discount" data-discount hidden>10% 할인</span>
        <small class="affordability" data-insufficient hidden>보유 성옥 부족</small>
      </div>
      <button class="buy primary" type="button" aria-label="${item.name} 구매" data-buy>구매</button>
    </article>`,
    )
    .join("");
}

function renderShop() {
  for (const card of $("shopGrid").querySelectorAll("[data-item]")) {
    const item = shopItems.get(card.dataset.item);
    const quantity = shopQuantity(item);
    const price = itemPrice(item, quantity);
    const canAfford = game.currency >= price;
    card.querySelector("[data-price]").textContent = fmt(price);
    card.querySelector("[data-discount]").hidden = quantity === 1;
    card.querySelector("[data-insufficient]").hidden = canAfford;
    const buy = card.querySelector("[data-buy]");
    buy.disabled = !canAfford;
    buy.setAttribute("aria-label", `${item.name} ${quantity}개 구매`);
    for (const button of card.querySelectorAll("[data-quantity]")) {
      button.setAttribute(
        "aria-pressed",
        String(Number(button.dataset.quantity) === quantity),
      );
    }
  }
}

function renderExhibits() {
  const exhibits = game.exhibits;
  const select = $("exRune");
  const previous = select.value;
  const displayedRunes = new Set(exhibits.map((entry) => entry.runeId));
  const eligible = game.runes.filter((rune) => rune.level >= EXHIBIT_MIN_LEVEL);
  const available = eligible.filter((rune) => !displayedRunes.has(rune.id));
  const full = exhibits.length >= EXHIBIT_LIMIT;
  const canExhibit = available.length > 0 && !full;
  select.replaceChildren(
    ...available.map(
      (rune) =>
        new Option(
          `+${rune.level} ${attributes[rune.attr].name} 룬`,
          String(rune.id),
        ),
    ),
  );
  if (available.some((rune) => String(rune.id) === previous))
    select.value = previous;
  $("exhibitSelect").hidden = !canExhibit;
  select.disabled = !canExhibit;
  $("exhibitBtn").disabled = !canExhibit;
  $("comment").disabled = !canExhibit;
  $("exhibitCount").textContent = exhibits.length;
  const unavailable = $("exhibitUnavailable");
  unavailable.hidden = canExhibit;
  unavailable.textContent = full
    ? "전시 공간이 가득 찼습니다. 새 룬을 전시하려면 먼저 전시 중인 룬을 철회하세요."
    : eligible.length
      ? "전시 가능한 룬을 모두 전시 중입니다."
      : "전시 가능한 +10강 룬이 없습니다.";

  const list = $("exhibitList");
  if (!exhibits.length) {
    list.innerHTML = '<p class="empty">아직 전시된 룬이 없습니다.</p>';
    return;
  }
  list.replaceChildren(
    ...exhibits.map(({ runeId, rune, comment }) => {
      const card = document.createElement("article");
      const name = `+${rune.level} ${attributes[rune.attr].name} 룬`;
      card.className = "exhibit-item";
      card.innerHTML = `${runeArt(rune, "exhibit")}
      <h3>${name}</h3><p></p><button type="button" data-withdraw="${runeId}" aria-label="${name} 전시 철회">철회</button>`;
      card.querySelector("p").textContent = comment || "코멘트 없음";
      return card;
    }),
  );
}

function renderGame() {
  $("currency").textContent = fmt(game.currency);
  renderForge();
  renderInventory();
  renderHistory();
  renderShop();
  renderExhibits();
}

function updateGame() {
  const grant = restoreForgeAccess(game);
  const recovery = grant
    ? `단조를 재개할 수 있도록 성옥 ${fmt(grant)}개를 지급했습니다.`
    : "";
  if (recovery) record(recovery, "good");
  saveGame(game);
  renderGame();
  return recovery;
}

function finishAction(message) {
  const recovery = updateGame();
  announce([message, recovery].filter(Boolean).join(" "));
}

function buy(item, quantity = 1) {
  if (!purchaseItem(game, item, quantity)) return;
  if (item.level) {
    resetBooks();
    clearEffect($("stage"));
    record(
      item.attr === undefined
        ? `새로운 +${item.level} 룬을 구매했습니다.`
        : "용등 개화로 검붉은 용 속성 룬이 탄생했습니다.",
      "good",
    );
  }
  finishAction(
    `${item.name} ${quantity}개 구매 · ${fmt(itemPrice(item, quantity))} 성옥`,
  );
}

$("enhanceBtn").addEventListener("click", () => {
  const stage = $("stage");
  clearEffect(stage);
  const previousArt = $("runeArt").firstElementChild;
  const result = enhanceRune(game, {
    useLuck: armedBooks.luck,
    useProtection: armedBooks.protect,
  });
  if (!result) return;
  resetBooks();
  const { kind, level } = result;
  const [label, tone, message] = {
    success: ["성공!", "good", `+${level} 강화 성공!`],
    critical: ["크리티컬!", "crit", `크리티컬! +${level} 룬 획득`],
    failure: ["실패", "bad", `강화 실패. +${level} 유지`],
    protected: [
      "수호 발동!",
      "good",
      `수호의 서 ${result.protectionUsed}개가 룬 파괴를 막았습니다.`,
    ],
    destroy: ["파괴", "boom", `+${level} 룬이 파괴되었습니다.`],
  }[kind];
  const details = [
    message,
    result.wasExhibited && "전시에서도 철회했습니다.",
    result.receivedReplacement && "무명의 돌을 지급했습니다.",
  ]
    .filter(Boolean)
    .join(" ");
  record(details, kind === "destroy" ? "bad" : tone);
  finishAction(details);
  playEffect(stage, { kind, label, tone, previousArt });
});

$("sellBtn").addEventListener("click", () => {
  const result = sellRune(game);
  if (!result) return;
  resetBooks();
  clearEffect($("stage"));
  const details = [
    `+${result.level} 룬을 ${fmt(result.price)} 성옥에 판매했습니다.`,
    result.wasExhibited && "전시에서도 철회했습니다.",
    result.receivedReplacement && "무명의 돌을 지급했습니다.",
  ]
    .filter(Boolean)
    .join(" ");
  record(details, "good");
  finishAction(details);
});

$("newRune").addEventListener("click", () => buy(starterRune));

for (const key of bookKeys) {
  $(`${key}Btn`).addEventListener("click", () => {
    armedBooks[key] = !armedBooks[key];
    renderForge({ keepArtwork: true });
    const book = shopItems.get(key);
    announce(
      armedBooks[key] ? `${book.name} 적용됨` : `${book.name} 적용 해제`,
    );
  });
}

$("inventory").addEventListener("click", (event) => {
  const button = event.target.closest("[data-rune-id]");
  if (!button || Number(button.dataset.runeId) === game.selected) return;
  game.selected = Number(button.dataset.runeId);
  resetBooks();
  clearEffect($("stage"));
  updateGame();
});

$("shopGrid").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const item = shopItems.get(button.closest("[data-item]").dataset.item);
  if (button.hasAttribute("data-buy")) {
    buy(item, shopQuantity(item));
  } else {
    shopQuantities.set(item.id, Number(button.dataset.quantity));
    renderShop();
  }
});

$("exhibitForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const rune = game.runes.find(
    (entry) => entry.id === Number($("exRune").value),
  );
  if (
    !rune ||
    rune.level < EXHIBIT_MIN_LEVEL ||
    game.exhibits.length >= EXHIBIT_LIMIT ||
    game.exhibits.some((entry) => entry.runeId === rune.id)
  )
    return;
  game.exhibits.push({
    runeId: rune.id,
    rune: { ...rune },
    comment: $("comment").value.trim(),
  });
  $("comment").value = "";
  updateGame();
  if ($("exhibitBtn").disabled) $("collectionTitle").focus();
  announce("+10강 이상 룬을 전시했습니다.");
});

$("exhibitList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-withdraw]");
  if (!button) return;
  const id = Number(button.dataset.withdraw);
  game.exhibits = game.exhibits.filter((entry) => entry.runeId !== id);
  updateGame();
  const nextFocus =
    $("exhibitList").querySelector("[data-withdraw]") ?? $("exRune");
  nextFocus.focus({ preventScroll: true });
  announce("룬 전시를 철회했습니다.");
});

for (const button of navButtons) {
  button.addEventListener("click", () => {
    if (button.hasAttribute("aria-current")) return;
    for (const navButton of navButtons) {
      const active = navButton === button;
      navButton.classList.toggle("active", active);
      $(navButton.dataset.view).hidden = !active;
      if (active) navButton.setAttribute("aria-current", "page");
      else navButton.removeAttribute("aria-current");
    }
    $(button.dataset.view).querySelector("h1").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
}

buildShop();
const recovery = updateGame();
if (recovery) announce(recovery);
