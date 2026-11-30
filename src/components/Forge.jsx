import { createMemo, For, Show } from "solid-js";
import {
  attributes,
  currentRune,
  ETHER_ATTRIBUTE,
  enhancementCost,
  enhancementRates,
  MAX_LEVEL,
  protectionCost,
  runeName,
  salePrice,
  starterRune,
} from "../game.js";
import { format, PanelHeading } from "./Layout.jsx";
import { RuneArt, RuneStage } from "./RuneArt.jsx";

const probabilityFormat = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 2,
});
const clock = new Intl.DateTimeFormat("ko-KR", {
  hour: "2-digit",
  minute: "2-digit",
});
const bookKeys = ["protect", "luck"];
export const bookNames = { protect: "수호의 서", luck: "행운의 서" };

function Probability(props) {
  const outcomes = createMemo(() => {
    if (!props.ready) return [];
    const chances = enhancementRates(props.level, props.armed.luck);
    return [
      ["성공", chances.success],
      ["크리티컬", chances.critical],
      ["실패", chances.failure],
      [props.armed.protect ? "파괴 방어" : "파괴", chances.destroy],
    ];
  });
  const effects = () =>
    [
      props.armed.protect &&
        `수호의 서 적용 · 파괴 시 ${props.required}개 소모`,
      props.armed.luck && "행운의 서 적용",
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <div class="prob" id="probability" hidden={!props.ready}>
      <h2>다음 강화 확률</h2>
      <dl class="prob-grid" id="probGrid">
        <For each={outcomes()}>
          {([label, chance]) => (
            <div>
              <dt>{label}</dt>
              <dd>{probabilityFormat.format(chance)}%</dd>
            </div>
          )}
        </For>
      </dl>
      <p class="prob-note" id="probNote" hidden={!effects()}>
        {effects()}
      </p>
    </div>
  );
}

function Record(props) {
  return (
    <section class="panel record" aria-labelledby="recordTitle">
      <div class="eyebrow" lang="en" aria-hidden="true">
        FORGE RECORD
      </div>
      <h2 id="recordTitle">단조 기록</h2>
      <p
        class="record-empty"
        id="recordEmpty"
        hidden={props.history.length > 0}
      >
        룬을 강화하면 여기에 결과가 표시됩니다.
      </p>
      <ol class="log" id="log" aria-labelledby="recordTitle">
        <For each={props.history}>
          {(entry) => {
            const date = new Date(entry.time);
            return (
              <li class={entry.tone}>
                <time datetime={date.toISOString()}>{clock.format(date)}</time>{" "}
                {entry.message}
              </li>
            );
          }}
        </For>
      </ol>
    </section>
  );
}

export function ForgeView(props) {
  const rune = createMemo(() => currentRune(props.game));
  const attribute = () => attributes[rune().attr];
  const level = () => rune().level;
  const ready = () => level() < MAX_LEVEL;
  const price = () => salePrice(rune());
  const cost = () => enhancementCost(level());
  const required = () => protectionCost(level());
  const currency = () => props.game.currency;
  const inventory = createMemo(
    () => new Map(props.game.runes.map((entry) => [entry.id, entry])),
  );

  return (
    <section
      id="forgeView"
      class="view"
      aria-labelledby="forgeTitle"
      hidden={props.hidden}
    >
      <div class="hero">
        <div class="panel">
          <PanelHeading id="forgeTitle" eyebrow="THE ANCIENT FORGE" focusable>
            고대의 단조대
          </PanelHeading>
          <div class="forge-body">
            <RuneStage rune={rune()} effect={props.effect} />
            <div class="rune-info">
              <div class="level">
                <strong id="level">+{level()}</strong>
                <span> 강화</span>
              </div>
              <p class="rune-name" id="runeName">
                {runeName(level())}
              </p>
              <p
                class="rune-attr"
                id="attribute"
                classList={{
                  "attribute-ether": rune().attr === ETHER_ATTRIBUTE,
                }}
                style={{ color: attribute()?.textColor ?? attribute()?.color }}
              >
                {attribute() ? `${attribute().name} 속성` : "속성 미각성"}
              </p>
              <Probability
                level={level()}
                ready={ready()}
                required={required()}
                armed={props.armed}
              />
              <div class="action-row">
                <button
                  class="primary"
                  type="button"
                  id="enhanceBtn"
                  disabled={props.pending || !ready() || currency() < cost()}
                  onClick={() =>
                    props.onAction({
                      type: "enhance",
                      runeId: rune().id,
                      useLuck: props.armed.luck,
                      useProtection: props.armed.protect,
                    })
                  }
                >
                  <span aria-hidden="true">⚒ </span>강화하기
                </button>
                <button
                  type="button"
                  id="sellBtn"
                  disabled={props.pending || !price()}
                  onClick={() =>
                    props.onAction({ type: "sell", runeId: rune().id })
                  }
                >
                  판매{" "}
                  <span id="salePrice" hidden={!price()}>
                    {format(price())} 성옥
                  </span>
                </button>
              </div>
              <div class="action-row">
                <For each={bookKeys}>
                  {(key) => (
                    <button
                      class="small book-button"
                      type="button"
                      id={`${key}Btn`}
                      aria-pressed={props.armed[key]}
                      disabled={
                        props.pending ||
                        !ready() ||
                        props.game.books[key] <
                          (key === "protect" ? required() : 1)
                      }
                      onClick={() => props.onToggleBook(key)}
                    >
                      {bookNames[key]}{" "}
                      <span class="book-stock">
                        보유{" "}
                        <b id={`${key}Count`}>
                          {format(props.game.books[key])}
                        </b>
                        개
                        <Show when={key === "protect"}>
                          <span id="protectNeed">
                            {ready() ? ` · 필요 ${required()}개` : ""}
                          </span>
                        </Show>
                      </span>
                    </button>
                  )}
                </For>
              </div>
              <p class="forge-cost" id="cost">
                {ready()
                  ? `강화 비용 ${format(cost())} 성옥${currency() < cost() ? " · 보유 성옥 부족" : ""}`
                  : "최대 강화 단계에 도달했습니다."}
              </p>
              <p class="sale-note" id="saleNote" hidden={!rune().purchasePrice}>
                구매 후 강화에 성공하기 전에는 구매가의 최대 80%에 판매할 수
                있습니다.
              </p>
            </div>
          </div>
          <div class="inventory">
            <div class="inventory-title">
              <h2>보유 룬</h2>
              <button
                class="small"
                type="button"
                id="newRune"
                disabled={props.pending || currency() < starterRune.price}
                onClick={() =>
                  props.onAction({
                    type: "buy",
                    itemId: starterRune.id,
                    quantity: 1,
                  })
                }
              >
                +1강 룬 구매{" "}
                <span id="newRunePrice">{format(starterRune.price)} 성옥</span>
              </button>
            </div>
            <div class="inventory-grid" id="inventory">
              <For each={Array.from(inventory().keys())}>
                {(id) => (
                  <Show when={inventory().get(id)}>
                    {(entry) => (
                      <button
                        class="inv-card"
                        classList={{ active: id === rune().id }}
                        type="button"
                        data-rune-id={id}
                        aria-pressed={id === rune().id}
                        disabled={props.pending}
                        onClick={() => {
                          if (id !== rune().id)
                            props.onAction({ type: "select", runeId: id });
                        }}
                      >
                        <RuneArt rune={entry()} location="inventory" />
                        <b>+{entry().level} 룬</b>
                        <small>
                          {entry().attr === null
                            ? "미각성"
                            : `${attributes[entry().attr].name} 속성`}
                        </small>
                      </button>
                    )}
                  </Show>
                )}
              </For>
            </div>
          </div>
        </div>
        <Record history={props.game.history} />
      </div>
    </section>
  );
}
