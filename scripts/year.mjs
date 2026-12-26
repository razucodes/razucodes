// Draws my contributions over the last 12 months, in light and dark:
// an animated calendar with one square per day, and a line graph of the running total.
// It counts what GitHub shows publicly.
import { writeFile } from "node:fs/promises";

const LOGIN = "razucodes";
const THEMES = {
  light: { line: "#7d8c1c", text: "#1f2328", muted: "#59636e", grid: "#d1d9e0", empty: "#ebedf0", levels: ["#dfe6a3", "#c6d15f", "#a0ae35", "#6b7918"] },
  dark: { line: "#c6d15f", text: "#f0f6fc", muted: "#9198a1", grid: "#30363d", empty: "#1b2129", levels: ["#4f5b26", "#76832f", "#98a62c", "#d6e26a"] },
};
const PLOT = { left: 52, right: 700, top: 56, bottom: 236 };

/** `days` is [{ date, contributionCount }], oldest first. */
export function chart(days, theme) {
  const c = THEMES[theme];
  let sum = 0;
  const totals = days.map((d) => (sum += d.contributionCount));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => s * 4 >= sum) ?? Math.ceil(sum / 4);
  const ticks = Array.from({ length: Math.max(1, Math.ceil(sum / step)) + 1 }, (_, i) => i * step);
  const x = (i) => PLOT.left + (i / (days.length - 1)) * (PLOT.right - PLOT.left);
  const y = (v) => PLOT.bottom - (v / ticks.at(-1)) * (PLOT.bottom - PLOT.top);

  const grid = ticks.map((t) =>
    `<path d="M${PLOT.left} ${y(t)}H${PLOT.right}" stroke="${c.grid}"/>` +
    `<text x="${PLOT.left - 10}" y="${y(t) + 5}" text-anchor="end" fill="${c.muted}">${t.toLocaleString("en")}</text>`).join("\n  ");
  // Every second month, named at its first day.
  const months = days.map((d, i) => ({ ...d, i })).filter((d) => d.date.endsWith("-01"))
    .filter((_, i, all) => (all.length - 1 - i) % 2 === 0)
    .map((d) => `<text x="${x(d.i).toFixed(1)}" y="${PLOT.bottom + 26}" text-anchor="middle" fill="${c.muted}">${
      new Date(`${d.date}T00:00Z`).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" })}</text>`).join("");
  const line = totals.map((t, i) => `${x(i).toFixed(1)} ${y(t).toFixed(1)}`).join("L");
  const [endX, endY] = [x(days.length - 1), y(sum)];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 272" role="img" aria-label="Line graph of my contributions over the last 12 months, as a running total that reaches ${sum}." font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="16">
  <text x="0" y="20" font-size="20" font-weight="700" fill="${c.text}">Contributions over 12 months, running total</text>
  ${grid}
  ${months}
  <path d="M${line}L${endX} ${PLOT.bottom}L${PLOT.left} ${PLOT.bottom}Z" fill="${c.line}" fill-opacity="0.14"/>
  <path d="M${line}" fill="none" stroke="${c.line}" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="${endX}" cy="${endY}" r="5" fill="${c.line}"/>
  <text x="${endX + 12}" y="${endY + 6}" font-size="18" font-weight="700" fill="${c.text}">${sum.toLocaleString("en")}</text>
</svg>
`;
}

const LEVELS = ["FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];
const SWEEP = 2.8; // seconds for the light to cross the year

/** `weeks` is [{ contributionDays: [{ date, contributionCount, contributionLevel }] }], oldest first. */
export function calendar(weeks, theme) {
  const c = THEMES[theme];
  const [LEFT, TOP, CELL] = [34, 66, 11];
  const pitch = (760 - LEFT) / weeks.length;
  const total = weeks.flatMap((w) => w.contributionDays).reduce((sum, d) => sum + d.contributionCount, 0);
  const x = (week) => (LEFT + week * pitch).toFixed(1);
  const y = (row) => (TOP + row * pitch).toFixed(1);
  const square = (week, row) => `M${x(week)} ${y(row)}h${CELL}v${CELL}h-${CELL}z`;

  const cells = weeks.flatMap((w, week) => w.contributionDays.map((d) =>
    ({ ...d, week, row: new Date(`${d.date}T00:00Z`).getUTCDay() })));
  const all = cells.map((d) => square(d.week, d.row)).join("");
  // Each square pops in as the light passes its week.
  const active = cells.filter((d) => d.contributionCount).map((d) =>
    `<path class="day" style="animation-delay:${((d.week / weeks.length) * SWEEP * 0.85 + d.row * 0.03).toFixed(2)}s" ` +
    `d="${square(d.week, d.row)}" fill="${c.levels[Math.max(0, LEVELS.indexOf(d.contributionLevel))]}"/>`).join("\n  ");

  // Each month is named above the week that holds its first day.
  const months = weeks.map((w, week) => ({ week, first: w.contributionDays.find((d) => d.date.endsWith("-01")) }))
    .filter(({ week, first }) => first && week < weeks.length - 2)
    .map(({ week, first }) => `<text x="${x(week)}" y="${TOP - 10}">${
      new Date(`${first.date}T00:00Z`).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" }).slice(0, 3)}</text>`).join("");
  const weekdays = [[1, "Mon"], [3, "Wed"], [5, "Fri"]].map(([row, name]) => `<text x="0" y="${(+y(row) + 10).toFixed(1)}">${name}</text>`).join("");
  const bottom = Math.round(TOP + 7 * pitch);
  const key = [c.empty, ...c.levels].map((fill, i) => `<path d="M${649 + i * 14} ${bottom + 12}h11v11h-11z" fill="${fill}"/>`).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 ${bottom + 28}" role="img" aria-label="Calendar of my contributions over the last 12 months, ${total} in total." font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="13">
  <style>
    .day { transform-box: fill-box; transform-origin: center }
    .light { opacity: 0 }
    @media (prefers-reduced-motion: no-preference) {
      .day { animation: pop 10s infinite backwards }
      .light { animation: sweep 10s linear infinite }
    }
    @keyframes pop {
      0% { opacity: 0; transform: scale(.2) }
      4% { opacity: 1; transform: scale(1.4) }
      7%, 66% { opacity: 1; transform: scale(1) }
      70%, 100% { opacity: 0; transform: scale(.2) }
    }
    @keyframes sweep {
      0% { opacity: 1; transform: translateX(0) }
      ${SWEEP * 10}% { opacity: 1; transform: translateX(${760 - LEFT + 130}px) }
      ${SWEEP * 10 + 1}%, 100% { opacity: 0; transform: translateX(${760 - LEFT + 130}px) }
    }
  </style>
  <defs>
    <clipPath id="squares"><path d="${all}"/></clipPath>
    <linearGradient id="beam"><stop stop-color="${c.line}" stop-opacity="0"/><stop offset="1" stop-color="${c.line}" stop-opacity=".9"/></linearGradient>
  </defs>
  <text x="0" y="20" font-size="20" font-weight="700" fill="${c.text}">${total.toLocaleString("en")} contributions in the last 12 months</text>
  <g fill="${c.muted}">${months}${weekdays}<text x="642" y="${bottom + 22}" text-anchor="end">Less</text><text x="724" y="${bottom + 22}">More</text></g>
  <path d="${all}" fill="${c.empty}"/>${key}
  <g clip-path="url(#squares)"><rect class="light" x="${LEFT - 130}" y="${TOP}" width="130" height="${bottom - TOP}" fill="url(#beam)"/></g>
  ${active}
</svg>
`;
}

const response = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
  body: JSON.stringify({
    query: `query ($login: String!) {
      user(login: $login) {
        contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount contributionLevel } } } }
      }
    }`,
    variables: { login: LOGIN },
  }),
});
const { data, errors } = await response.json();
// Failing keeps the last good chart in place.
if (!response.ok || errors || !data?.user) throw new Error(`GitHub API error: ${JSON.stringify(errors ?? response.status)}`);
const { weeks } = data.user.contributionsCollection.contributionCalendar;
const days = weeks.flatMap((w) => w.contributionDays);
for (const theme of Object.keys(THEMES)) {
  await writeFile(`assets/calendar-${theme}.svg`, calendar(weeks, theme));
  await writeFile(`assets/year-${theme}.svg`, chart(days, theme));
}
