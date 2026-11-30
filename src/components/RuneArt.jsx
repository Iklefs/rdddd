import { createMemo, For, Show } from "solid-js";
import { attributes, ETHER_ATTRIBUTE } from "../game.js";

const shapes = {
  rock: "M89 79 133 53 185 68 221 113 208 173 164 220 104 208 69 160 61 116Z",
  diamond: "M150 38 246 150 150 262 54 150Z",
  hex: "M150 35 235 84 235 185 150 235 65 185 65 84Z",
  star: "M150 25 180 112 273 115 201 173 225 265 150 211 75 265 99 173 27 115 120 112Z",
};

function runeShape(level) {
  if (level >= 20) return "star";
  if (level >= 15) return "hex";
  if (level >= 10) return "circle";
  return level >= 5 ? "diamond" : "rock";
}

export function RuneArt(props) {
  const level = () => props.rune.level;
  const color = () => attributes[props.rune.attr]?.color ?? "#858b95";
  const shape = createMemo(() => runeShape(level()));
  const stone = () => `stone-${props.location}-${props.rune.id}`;
  const shine = () => `shine-${props.location}-${props.rune.id}`;
  const cracks = () =>
    level() < 5
      ? "M111 87 134 128 111 160 148 182 169 139 194 111M134 128 177 119M148 182 139 211"
      : "M150 75 137 142 175 165 150 220M137 142 95 154M175 165 213 145";

  return (
    <svg
      viewBox="0 0 300 300"
      color={color()}
      class="rune-svg"
      aria-hidden="true"
      focusable="false"
      classList={{
        glow: level() >= 10,
        "ether-rune": props.rune.attr === ETHER_ATTRIBUTE,
        hit: props.hit,
        broken: props.broken,
      }}
    >
      <defs>
        <linearGradient id={stone()} x1="0" y1="0" x2="1" y2="1">
          <stop stop-color={level() ? color() : "#a8adb3"} stop-opacity=".95" />
          <stop
            offset=".45"
            stop-color={level() ? color() : "#666d77"}
            stop-opacity=".68"
          />
          <stop offset="1" stop-color="#161b24" />
        </linearGradient>
        <radialGradient id={shine()}>
          <stop stop-color={color()} stop-opacity=".65" />
          <stop offset="1" stop-color={color()} stop-opacity="0" />
        </radialGradient>
      </defs>
      <Show when={level() >= 10}>
        <circle
          cx="150"
          cy="150"
          r={level() >= 15 ? 125 : 112}
          fill={`url(#${shine()})`}
          opacity={level() >= 15 ? 0.8 : 0.45}
        />
      </Show>
      <g
        stroke={color()}
        stroke-width={shape() === "rock" ? 3 : 4}
        stroke-linejoin="round"
        fill={`url(#${stone()})`}
      >
        <Show
          when={shape() === "circle"}
          fallback={<path d={shapes[shape()]} />}
        >
          <circle cx="150" cy="150" r="91" />
        </Show>
      </g>
      <path
        d={cracks()}
        stroke={level() ? "#fff4d0" : "#c4c7cb"}
        stroke-opacity={level() ? 0.65 : 0.35}
        stroke-width="2"
        fill="none"
        stroke-linecap="round"
      />
      <path
        d="M150 95v-24m0 158v-24M95 150H71m158 0h-24"
        fill="none"
        stroke={color()}
        stroke-opacity=".55"
        stroke-width="1.4"
      />
      <text
        x="150"
        y="157"
        fill={level() ? color() : "#bfc4ca"}
        font-family="serif"
        font-size="18"
        opacity=".8"
        text-anchor="middle"
      >
        ᚱ ᚢ ᚾ
      </text>
      <Show when={level() >= 10}>
        <circle
          cx="150"
          cy="150"
          r={level() >= 15 ? 117 : 104}
          fill="none"
          stroke={color()}
          stroke-width={level() >= 15 ? 3 : 1.5}
          stroke-dasharray={level() >= 15 ? "3 7" : "2 9"}
          opacity=".8"
        />
      </Show>
      <Show when={level() >= 20}>
        <g fill="#fff4bd">
          <circle cx="150" cy="15" r="3" />
          <circle cx="285" cy="150" r="3" />
          <circle cx="150" cy="285" r="3" />
          <circle cx="15" cy="150" r="3" />
        </g>
      </Show>
    </svg>
  );
}

function sparks() {
  return Array.from({ length: 18 }, () => {
    const angle = Math.random() * 2 * Math.PI;
    const distance = 75 + Math.random() * 95;
    return {
      "--dx": `${Math.cos(angle) * distance}px`,
      "--dy": `${Math.sin(angle) * distance}px`,
      "animation-delay": `${Math.random() * 90}ms`,
    };
  });
}

function lightning() {
  const startX = 70 + Math.random() * 160;
  const startY = 25 + Math.random() * 45;
  const endX = 90 + Math.random() * 120;
  const endY = 245 + Math.random() * 30;
  const points = Array.from({ length: 5 }, (_, index) => {
    const progress = (index + 1) / 6;
    const x = startX + (endX - startX) * progress + (Math.random() - 0.5) * 48;
    const y = startY + (endY - startY) * progress;
    return `L${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return `M${startX} ${startY} ${points.join(" ")} L${endX} ${endY}`;
}

function ForgeEffect(props) {
  const particles = props.effect.motion ? sparks() : [];
  return (
    <div class="forge-effect">
      <span class={`result-text ${props.effect.tone}`}>
        {props.effect.label}
      </span>
      <For each={particles}>
        {(style) => <i class="forge-particle" style={style} />}
      </For>
      <Show when={props.effect.motion && props.effect.kind === "critical"}>
        <svg class="lightning-bolt" viewBox="0 0 300 300">
          <path d={lightning()} />
        </svg>
      </Show>
      <Show
        when={
          props.effect.motion &&
          props.effect.kind === "destroy" &&
          props.effect.previous
        }
      >
        <RuneArt rune={props.effect.previous} location="outgoing" broken />
      </Show>
    </div>
  );
}

export function RuneStage(props) {
  return (
    <div class="rune-stage" id="stage" aria-hidden="true">
      <div id="runeArt" class="rune-art">
        <Show when={props.rune} keyed>
          {(rune) => (
            <RuneArt
              rune={rune}
              location="forge"
              hit={props.effect?.motion && props.effect.kind !== "destroy"}
            />
          )}
        </Show>
      </div>
      <Show when={props.effect} keyed>
        {(effect) => <ForgeEffect effect={effect} />}
      </Show>
    </div>
  );
}
