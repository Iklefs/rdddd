import { For, Show } from "solid-js";

const formatNumber = new Intl.NumberFormat("ko-KR");
export const format = (number) => formatNumber.format(number);
export const views = [
  { id: "shopView", title: "shopTitle", label: "상점" },
  { id: "forgeView", title: "forgeTitle", label: "단조" },
  { id: "exhibitView", title: "exhibitTitle", label: "전시" },
  { id: "rankingView", title: "rankingTitle", label: "순위" },
];

export function Header(props) {
  return (
    <>
      <a class="skip-link" id="skipGame" href="#game" hidden={!props.game}>
        게임 화면으로 건너뛰기
      </a>
      <header class="site-header">
        <div class="brand">
          룬의 연대기 <small lang="en">CHRONICLES OF THE RUNE</small>
        </div>
        <Show when={props.game}>
          <div class="player-header">
            <Show when={props.nickname}>
              <span id="playerName" class="player-name">
                {props.nickname}
              </span>
            </Show>
            <div class="wallet" id="gameWallet">
              <i class="gem" aria-hidden="true" />
              <span id="currency">{format(props.game.currency)}</span>
              <small>성옥</small>
            </div>
          </div>
        </Show>
      </header>
    </>
  );
}

export function PanelHeading(props) {
  return (
    <div class="panel-head">
      <Show when={props.eyebrow}>
        <div class="eyebrow" lang="en" aria-hidden="true">
          {props.eyebrow}
        </div>
      </Show>
      <h1 id={props.id} tabindex={props.focusable ? -1 : undefined}>
        {props.children}
      </h1>
    </div>
  );
}

export function Navigation(props) {
  return (
    <nav class="bottom-nav" id="gameNav" aria-label="게임 화면">
      <For each={props.online ? views : views.slice(0, 3)}>
        {(view) => (
          <button
            class="nav-btn"
            classList={{ active: props.active === view.id }}
            id={view.id === "rankingView" ? "rankingNav" : undefined}
            type="button"
            data-view={view.id}
            aria-controls={view.id}
            aria-current={props.active === view.id ? "page" : undefined}
            onClick={() => props.onSelect(view)}
          >
            {view.label}
          </button>
        )}
      </For>
    </nav>
  );
}
