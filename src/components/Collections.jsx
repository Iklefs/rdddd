import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
  attributes,
  BOOK_QUANTITIES,
  EXHIBIT_LIMIT,
  EXHIBIT_MIN_LEVEL,
  itemPrice,
  items,
} from "../game.js";
import { format, PanelHeading } from "./Layout.jsx";
import { RuneArt } from "./RuneArt.jsx";

export function ShopView(props) {
  const [quantities, setQuantities] = createSignal({});
  return (
    <section
      id="shopView"
      class="view"
      aria-labelledby="shopTitle"
      hidden={props.hidden}
    >
      <div class="panel">
        <PanelHeading id="shopTitle" eyebrow="RELIC MERCHANT" focusable>
          유물 상점
        </PanelHeading>
        <p class="notice">
          수호의 서는 파괴를 막을 때만 소모됩니다. 행운의 서는 적용한 강화 1회에
          소모됩니다. 5개 이상 묶음 구매 시 10% 할인됩니다.
        </p>
        <div class="section-grid" id="shopGrid">
          <For each={items}>
            {(item) => {
              const quantity = () => quantities()[item.id] ?? 1;
              const price = () => itemPrice(item, quantity());
              const canAfford = () => props.game.currency >= price();
              return (
                <article class="panel shop-card" data-item={item.id}>
                  <h2>{item.name}</h2>
                  <p>{item.description}</p>
                  <Show when={!item.level}>
                    <div
                      class="qty"
                      role="group"
                      aria-label={`${item.name} 구매 수량`}
                    >
                      <For each={BOOK_QUANTITIES}>
                        {(amount) => (
                          <button
                            type="button"
                            data-quantity={amount}
                            aria-pressed={quantity() === amount}
                            onClick={() =>
                              setQuantities((previous) => ({
                                ...previous,
                                [item.id]: amount,
                              }))
                            }
                          >
                            {amount}개
                          </button>
                        )}
                      </For>
                    </div>
                  </Show>
                  <div class="shop-pricing">
                    <span class="price">
                      <i class="gem" aria-hidden="true" />{" "}
                      <span data-price="">{format(price())}</span> 성옥
                    </span>
                    <span
                      class="discount"
                      data-discount=""
                      hidden={quantity() === 1}
                    >
                      10% 할인
                    </span>
                    <small
                      class="affordability"
                      data-insufficient=""
                      hidden={canAfford()}
                    >
                      보유 성옥 부족
                    </small>
                  </div>
                  <button
                    class="buy primary"
                    type="button"
                    aria-label={`${item.name} ${quantity()}개 구매`}
                    data-buy=""
                    disabled={props.pending || !canAfford()}
                    onClick={() =>
                      props.onAction({
                        type: "buy",
                        itemId: item.id,
                        quantity: quantity(),
                      })
                    }
                  >
                    구매
                  </button>
                </article>
              );
            }}
          </For>
        </div>
      </div>
    </section>
  );
}

function exhibitName(rune) {
  return `+${rune.level} ${attributes[rune.attr].name} 룬`;
}

export function ExhibitView(props) {
  const [selected, setSelected] = createSignal(0);
  const [comment, setComment] = createSignal("");
  const exhibits = () => props.game.exhibits;
  const eligible = createMemo(() =>
    props.game.runes.filter((rune) => rune.level >= EXHIBIT_MIN_LEVEL),
  );
  const available = createMemo(() => {
    const displayed = new Set(exhibits().map((entry) => entry.runeId));
    return eligible().filter((rune) => !displayed.has(rune.id));
  });
  const chosen = () =>
    available().find((rune) => rune.id === selected()) ?? available()[0];
  createEffect(() => {
    const id = chosen()?.id;
    if (id && id !== selected()) setSelected(id);
  });
  const full = () => exhibits().length >= EXHIBIT_LIMIT;
  const canExhibit = () => available().length > 0 && !full();
  const unavailable = () =>
    full()
      ? "전시 공간이 가득 찼습니다. 새 룬을 전시하려면 먼저 전시 중인 룬을 철회하세요."
      : eligible().length
        ? "전시 가능한 룬을 모두 전시 중입니다."
        : "전시 가능한 +10강 룬이 없습니다.";
  let title;
  let list;
  let picker;

  async function exhibit(event) {
    event.preventDefault();
    if (!canExhibit() || props.pending) return;
    const submitted = comment();
    const applied = await props.onAction({
      type: "exhibit",
      runeId: chosen().id,
      comment: submitted,
    });
    if (!applied) return;
    if (comment() === submitted) setComment("");
    if (!props.hidden && !canExhibit()) title.focus();
  }

  async function withdraw(id) {
    if (
      (await props.onAction({ type: "withdraw", runeId: id })) &&
      !props.hidden
    ) {
      (list.querySelector("[data-withdraw]") ?? picker).focus({
        preventScroll: true,
      });
    }
  }

  return (
    <section
      id="exhibitView"
      class="view"
      aria-labelledby="exhibitTitle"
      hidden={props.hidden}
    >
      <div class="panel">
        <PanelHeading id="exhibitTitle" eyebrow="HALL OF ETERNITY" focusable>
          영원의 전시관
        </PanelHeading>
        <div class="display-layout">
          <form class="exhibit-card" id="exhibitForm" onSubmit={exhibit}>
            <h2>나의 룬 전시</h2>
            <p class="exhibit-hint">
              +10강 이상의 룬을 최대 9개까지 전시할 수 있습니다.
            </p>
            <div id="exhibitSelect" hidden={!canExhibit()}>
              <label for="exRune">전시할 룬</label>
              <select
                id="exRune"
                ref={picker}
                required
                disabled={!canExhibit()}
                onChange={(event) =>
                  setSelected(Number(event.currentTarget.value))
                }
              >
                <For each={available()}>
                  {(rune) => (
                    <option value={rune.id} selected={rune.id === chosen()?.id}>
                      {exhibitName(rune)}
                    </option>
                  )}
                </For>
              </select>
            </div>
            <p class="empty" id="exhibitUnavailable" hidden={canExhibit()}>
              {unavailable()}
            </p>
            <label for="comment">
              코멘트 <span>(선택)</span>
            </label>
            <textarea
              id="comment"
              maxlength="180"
              placeholder="이 룬에 대한 나만의 코멘트를 남겨보세요."
              disabled={!canExhibit()}
              value={comment()}
              onInput={(event) => setComment(event.currentTarget.value)}
            />
            <button
              class="primary"
              type="submit"
              id="exhibitBtn"
              disabled={!canExhibit() || props.pending}
            >
              전시하기
            </button>
          </form>
          <section class="exhibit-card" aria-labelledby="collectionTitle">
            <h2 id="collectionTitle" ref={title} tabindex="-1">
              전시 중인 룬 <span id="exhibitCount">{exhibits().length}</span> /
              9
            </h2>
            <div class="exhibit-list" id="exhibitList" ref={list}>
              <For
                each={exhibits()}
                fallback={<p class="empty">아직 전시된 룬이 없습니다.</p>}
              >
                {({ runeId, rune, comment }) => (
                  <article class="exhibit-item">
                    <RuneArt rune={rune} location="exhibit" />
                    <h3>{exhibitName(rune)}</h3>
                    <p>{comment || "코멘트 없음"}</p>
                    <button
                      type="button"
                      data-withdraw={runeId}
                      aria-label={`${exhibitName(rune)} 전시 철회`}
                      disabled={props.pending}
                      onClick={() => withdraw(runeId)}
                    >
                      철회
                    </button>
                  </article>
                )}
              </For>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
