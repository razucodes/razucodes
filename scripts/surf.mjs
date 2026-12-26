// Draws the banner on my profile from live surf data.
// The beaches, API client and scoring all come from my SEQ Beach Check project:
//   node scripts/surf.mjs <path to seq-beach-check>
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const W = 840;
const H = 440;

const SKIES = {
  dawn: { top: "#2b2350", bottom: "#b4513f", sun: "#ffd9a0", sea: ["#3f6f8c", "#27536f", "#143a54"] },
  day: { top: "#0a4a75", bottom: "#1b7a9b", sun: "#ffe9a8", sea: ["#2f9fae", "#17788e", "#0b5068"] },
  dusk: { top: "#33204f", bottom: "#a8465a", sun: "#ffb98a", sea: ["#4b5f8c", "#33446f", "#1d2b4c"] },
  night: { top: "#070d1f", bottom: "#17345a", sun: "#e8eefc", sea: ["#24557a", "#173c5b", "#0b2238"] },
};

export function skyFor(hour) {
  if (hour >= 5 && hour < 7) return "dawn";
  if (hour >= 7 && hour < 17) return "day";
  if (hour >= 17 && hour < 19) return "dusk";
  return "night";
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One seamless wave, two canvases wide so it can slide by one canvas and loop. */
function wave(y, amplitude, length) {
  let d = `M0 ${y}`;
  for (let x = 0; x < W * 2; x += length) {
    d += ` q${length / 4} ${-amplitude} ${length / 2} 0 t${length / 2} 0`;
  }
  return `${d} V${H} H0 Z`;
}

function clockLabel(iso) {
  const [h, m] = iso.slice(11, 16).split(":").map(Number);
  const day = new Date(`${iso.slice(0, 10)}T00:00Z`).toLocaleDateString("en-AU", {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
  });
  return `${day}, ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** `beaches` is [{ name, score, waveHeight, waterTemp }], or empty when there is no reading yet. */
export function banner({ beaches, updated }) {
  const hour = updated ? Number(updated.slice(11, 13)) : 10;
  const kind = skyFor(hour);
  const sky = SKIES[kind];
  const best = [...beaches].sort((a, b) => b.score - a.score)[0];
  // The waves in the picture are as big as the swell at the best beach.
  const amp = Math.min(40, Math.max(8, 8 + (best?.waveHeight ?? 1) * 13));

  const rider = kind === "night" ? "#dfe8f7" : "#14202e";
  const stars = kind === "night"
    ? Array.from({ length: 34 }, (_, i) =>
        `<circle cx="${(i * 197) % W}" cy="${(i * 71) % 230}" r="${1 + (i % 3) * 0.5}" fill="#fff" opacity="${0.35 + (i % 4) * 0.15}"/>`).join("")
    : "";

  const text = best
    ? `<text x="44" y="190" class="s" font-size="20" opacity=".9">Best surf near me</text>
  <text x="44" y="228" class="b" font-size="32">${esc(best.name)}</text>
  <text x="44" y="260" class="s" font-size="20">${best.score}/10 · ${best.waveHeight.toFixed(1)} m swell${best.waterTemp == null ? "" : ` · ${Math.round(best.waterTemp)}°C water`}</text>`
    : `<text x="44" y="215" class="b" font-size="28">Checking the surf…</text>`;

  const label = best
    ? `Raju Lamsal, IT support, DevOps and web development in Brisbane. Best surf nearby: ${best.name}, ${best.score} out of 10.`
    : "Raju Lamsal, IT support, DevOps and web development in Brisbane.";

  const speeds = [26, 18, 12];
  const seas = sky.sea.map((fill, i) =>
    `<path class="w" style="animation-duration:${speeds[i]}s" fill="${fill}" d="${wave(318 + i * 36, amp * (0.6 + i * 0.2), [420, 280, 210][i])}"/>`).join("\n  ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
  <style>
    text { fill: #fff; font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif }
    .b { font-weight: 700 } .s { font-weight: 500 }
    .w { animation: slide linear infinite }
    .f { animation: bob 5s ease-in-out infinite alternate }
    @keyframes slide { to { transform: translateX(-${W}px) } }
    @keyframes bob { from { transform: translateY(-5px) rotate(-5deg) } to { transform: translateY(6px) rotate(4deg) } }
    @media (prefers-reduced-motion: reduce) { .w, .f { animation: none } }
  </style>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset=".8" stop-color="${sky.bottom}"/></linearGradient>
    <clipPath id="r"><rect width="${W}" height="${H}" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#r)">
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  ${stars}
  <circle cx="680" cy="${kind === "day" ? 100 : kind === "night" ? 90 : 262}" r="${kind === "night" ? 34 : 48}" fill="${sky.sun}"/>
  <text x="44" y="86" class="b" font-size="54">Raju Lamsal</text>
  <text x="44" y="122" class="s" font-size="23">IT support, DevOps and web development</text>
  ${text}
  ${seas.split("\n  ").slice(0, 1).join("")}
  <g transform="translate(610 ${318 - amp * 0.2})"><g class="f">
    <path d="M-62 6 Q0 24 66 -4 Q4 8 -62 6 Z" fill="#fff4dc"/>
    <path d="M-12 8 L-2 -14 L-16 -34 L-6 -44 L10 -20 L6 -8 L18 7" fill="none" stroke="${rider}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-34 -28 L-10 -36 L16 -44" fill="none" stroke="${rider}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="-7" cy="-58" r="9" fill="${rider}"/>
  </g></g>
  ${seas.split("\n  ").slice(1).join("\n  ")}
  ${updated ? `<text x="${W - 24}" y="${H - 18}" text-anchor="end" class="s" font-size="17">${clockLabel(updated)} Brisbane time</text>` : ""}
  </g>
</svg>
`;
}

async function main(source) {
  const lib = (file) => import(pathToFileURL(resolve(source, "src/lib", file)).href);
  const [{ BEACHES }, { fetchConditions }, { scoreBeach }] = await Promise.all([
    lib("beaches.ts"), lib("api.ts"), lib("scoring.ts"),
  ]);
  const conditions = await fetchConditions(BEACHES);
  const beaches = BEACHES.flatMap((b) => {
    const c = conditions[b.slug];
    if (!c || c.waveHeight == null) return [];
    return [{ name: b.name, score: scoreBeach(b.facing, c).value, waveHeight: c.waveHeight, waterTemp: c.waterTemp }];
  });
  // Failing keeps the last good banner in place.
  if (!beaches.length) throw new Error("No swell data for any beach");
  await writeFile("assets/banner.svg", banner({ beaches, updated: Object.values(conditions)[0].updated }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2] ?? "seq-beach-check");
}
