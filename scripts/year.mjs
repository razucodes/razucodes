// Draws a line graph of my contributions over the last 12 months as a running total, in light and dark.
// It counts what GitHub shows publicly.
import { writeFile } from "node:fs/promises";

const LOGIN = "razucodes";
const THEMES = {
  light: { line: "#7d8c1c", text: "#1f2328", muted: "#59636e", grid: "#d1d9e0" },
  dark: { line: "#c6d15f", text: "#f0f6fc", muted: "#9198a1", grid: "#30363d" },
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

const response = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
  body: JSON.stringify({
    query: `query ($login: String!) {
      user(login: $login) {
        contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount } } } }
      }
    }`,
    variables: { login: LOGIN },
  }),
});
const { data, errors } = await response.json();
// Failing keeps the last good chart in place.
if (!response.ok || errors || !data?.user) throw new Error(`GitHub API error: ${JSON.stringify(errors ?? response.status)}`);
const days = data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
for (const theme of Object.keys(THEMES)) await writeFile(`assets/year-${theme}.svg`, chart(days, theme));
