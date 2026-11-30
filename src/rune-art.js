import { attributes, ETHER_ATTRIBUTE } from "./game.js";

const shapes = {
  rock: '<path d="M89 79 133 53 185 68 221 113 208 173 164 220 104 208 69 160 61 116Z"/>',
  diamond: '<path d="M150 38 246 150 150 262 54 150Z"/>',
  circle: '<circle cx="150" cy="150" r="91"/>',
  hex: '<path d="M150 35 235 84 235 185 150 235 65 185 65 84Z"/>',
  star: '<path d="M150 25 180 112 273 115 201 173 225 265 150 211 75 265 99 173 27 115 120 112Z"/>',
};

function runeShape(level) {
  if (level >= 20) return "star";
  if (level >= 15) return "hex";
  if (level >= 10) return "circle";
  return level >= 5 ? "diamond" : "rock";
}

export function runeArt(rune, location) {
  const { id, level, attr } = rune;
  const color = attributes[attr]?.color ?? "#858b95";
  const shape = runeShape(level);
  const stone = `stone-${location}-${id}`;
  const shine = `shine-${location}-${id}`;
  const classes = [
    "rune-svg",
    level >= 10 && "glow",
    attr === ETHER_ATTRIBUTE && "ether-rune",
  ]
    .filter(Boolean)
    .join(" ");
  const cracks =
    level < 5
      ? "M111 87 134 128 111 160 148 182 169 139 194 111M134 128 177 119M148 182 139 211"
      : "M150 75 137 142 175 165 150 220M137 142 95 154M175 165 213 145";

  return `<svg viewBox="0 0 300 300" class="${classes}" style="--rune-glow: ${color}" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${stone}" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="${level ? color : "#a8adb3"}" stop-opacity=".95"/>
        <stop offset=".45" stop-color="${level ? color : "#666d77"}" stop-opacity=".68"/>
        <stop offset="1" stop-color="#161b24"/>
      </linearGradient>
      <radialGradient id="${shine}">
        <stop stop-color="${color}" stop-opacity=".65"/>
        <stop offset="1" stop-color="${color}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    ${level >= 10 ? `<circle cx="150" cy="150" r="${level >= 15 ? 125 : 112}" fill="url(#${shine})" opacity="${level >= 15 ? 0.8 : 0.45}"/>` : ""}
    <g stroke="${color}" stroke-width="${shape === "rock" ? 3 : 4}" stroke-linejoin="round" fill="url(#${stone})">${shapes[shape]}</g>
    <path d="${cracks}" stroke="${level ? "#fff4d0" : "#c4c7cb"}" stroke-opacity="${level ? 0.65 : 0.35}" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M150 95v-24m0 158v-24M95 150H71m158 0h-24" fill="none" stroke="${color}" stroke-opacity=".55" stroke-width="1.4"/>
    <text x="150" y="157" fill="${level ? color : "#bfc4ca"}" font-family="serif" font-size="18" opacity=".8" text-anchor="middle">ᚱ ᚢ ᚾ</text>
    ${level >= 10 ? `<circle cx="150" cy="150" r="${level >= 15 ? 117 : 104}" fill="none" stroke="${color}" stroke-width="${level >= 15 ? 3 : 1.5}" stroke-dasharray="${level >= 15 ? "3 7" : "2 9"}" opacity=".8"/>` : ""}
    ${level >= 20 ? '<g fill="#fff4bd"><circle cx="150" cy="15" r="3"/><circle cx="285" cy="150" r="3"/><circle cx="150" cy="285" r="3"/><circle cx="15" cy="150" r="3"/></g>' : ""}
  </svg>`;
}

function addSparks(stage) {
  for (let i = 0; i < 18; i++) {
    const spark = document.createElement("i");
    const angle = Math.random() * 2 * Math.PI;
    const distance = 75 + Math.random() * 95;
    spark.className = "forge-particle";
    spark.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    spark.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
    spark.style.animationDelay = `${Math.random() * 90}ms`;
    stage.append(spark);
  }
}

function addLightning(stage) {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const overlay = document.createElementNS(svgNamespace, "svg");
  const path = document.createElementNS(svgNamespace, "path");
  overlay.setAttribute("viewBox", "0 0 300 300");
  overlay.setAttribute("class", "lightning-bolt");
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
  path.setAttribute(
    "d",
    `M${startX} ${startY} ${points.join(" ")} L${endX} ${endY}`,
  );
  overlay.append(path);
  stage.append(overlay);
}

let effectTimer;

export function clearEffect(stage) {
  clearTimeout(effectTimer);
  stage
    .querySelectorAll(".forge-effect")
    .forEach((element) => element.remove());
}

export function playEffect(stage, { kind, label, tone, previousArt }) {
  const effect = document.createElement("div");
  const result = document.createElement("span");
  effect.className = "forge-effect";
  result.className = `result-text ${tone}`;
  result.textContent = label;
  effect.append(result);

  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    addSparks(effect);
    if (kind === "critical") addLightning(effect);
    if (kind === "destroy" && previousArt) {
      previousArt.classList.add("broken");
      effect.append(previousArt);
    } else {
      stage.querySelector(".rune-svg")?.classList.add("hit");
    }
  }
  stage.append(effect);
  effectTimer = setTimeout(() => effect.remove(), 1300);
}
