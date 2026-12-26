// Draws a chart of my commits per day, in light and dark.
// It counts what GitHub shows publicly, so commits in private repositories are left out.
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const LOGIN = "razucodes";
const DAYS = 30;
const DAY_MS = 86_400_000;

const THEMES = {
  light: { bar: "#7d8c1c", text: "#1f2328", muted: "#59636e", grid: "#d1d9e0" },
  dark: { bar: "#c6d15f", text: "#f0f6fc", muted: "#9198a1", grid: "#3d444d" },
};

const W = 720;
const H = 330;
const PLOT = { left: 72, right: 708, top: 72, bottom: 264 };

/** The last `days` dates up to and including `today` ("2026-12-26"). */
export function lastDays(today, days = DAYS) {
  const end = Date.parse(`${today}T00:00Z`);
  return Array.from({ length: days }, (_, i) => new Date(end - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10));
}

/** Whole-number ticks from 0 to at least `max`. */
export function ticksFor(max) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => s * 5 >= max) ?? Math.ceil(max / 5);
  const count = Math.max(2, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

const shortDate = (date) =>
  new Date(`${date}T00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** `series` is [{ date, commits }], one entry per day, oldest first. */
export function chart(series, theme) {
  const c = THEMES[theme];
  const ticks = ticksFor(Math.max(...series.map((d) => d.commits)));
  const y = (v) => PLOT.bottom - (v / ticks.at(-1)) * (PLOT.bottom - PLOT.top);
  const slot = (PLOT.right - PLOT.left) / series.length;
  const mid = (i) => PLOT.left + slot * (i + 0.5);
  const bar = Math.min(24, slot * 0.66);

  const total = series.reduce((sum, d) => sum + d.commits, 0);
  const peak = series.reduce((best, d, i) => (d.commits > series[best].commits ? i : best), 0);
  const label = `Commits per day over the last ${series.length} days: ${total} in total` +
    (total ? `, with the most on ${shortDate(series[peak].date)} (${series[peak].commits}).` : ".");

  const grid = ticks.map((t) =>
    `<path d="M${PLOT.left} ${y(t)}H${PLOT.right}" stroke="${c.grid}"/>` +
    `<text x="${PLOT.left - 10}" y="${y(t) + 6}" text-anchor="end" fill="${c.muted}">${t}</text>`).join("\n  ");

  const bars = series.map((d, i) => {
    if (!d.commits) return "";
    const [x, top] = [mid(i) - bar / 2, y(d.commits)];
    const r = Math.min(4, PLOT.bottom - top);
    return `<path fill="${c.bar}" d="M${x} ${PLOT.bottom}V${top + r}q0 ${-r} ${r} ${-r}H${x + bar - r}q${r} 0 ${r} ${r}V${PLOT.bottom}Z"/>`;
  }).filter(Boolean).join("\n  ");

  // One date a week, counted back from today.
  const dates = series.map((d, i) => ((series.length - 1 - i) % 7 === 0
    ? `<text x="${i === series.length - 1 ? PLOT.right : mid(i)}" y="${PLOT.bottom + 26}" text-anchor="${i === series.length - 1 ? "end" : "middle"}" fill="${c.muted}">${shortDate(d.date)}</text>`
    : "")).filter(Boolean).join("\n  ");

  const peakLabel = total
    ? `<text x="${mid(peak)}" y="${y(series[peak].commits) - 8}" text-anchor="middle" font-weight="600" fill="${c.text}">${series[peak].commits}</text>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="18">
  <text x="4" y="24" font-size="22" font-weight="600" fill="${c.text}">${total} public ${total === 1 ? "commit" : "commits"} in the last ${series.length} days</text>
  ${grid}
  ${bars}
  ${peakLabel}
  ${dates}
  <text transform="translate(20 ${(PLOT.top + PLOT.bottom) / 2}) rotate(-90)" text-anchor="middle" fill="${c.muted}">Commits</text>
  <text x="${(PLOT.left + PLOT.right) / 2}" y="${H - 8}" text-anchor="middle" fill="${c.muted}">Date</text>
</svg>
`;
}

async function commitsByDate(dates) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
    body: JSON.stringify({
      query: `query ($login: String!, $from: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from) {
            commitContributionsByRepository(maxRepositories: 100) {
              contributions(first: 100) { nodes { occurredAt commitCount } }
            }
          }
        }
      }`,
      variables: { login: LOGIN, from: `${dates[0]}T00:00:00Z` },
    }),
  });
  const { data, errors } = await response.json();
  // Failing keeps the last good chart in place.
  if (!response.ok || errors || !data?.user) throw new Error(`GitHub API error: ${JSON.stringify(errors ?? response.status)}`);

  const counts = new Map(dates.map((d) => [d, 0]));
  for (const repo of data.user.contributionsCollection.commitContributionsByRepository) {
    for (const { occurredAt, commitCount } of repo.contributions.nodes) {
      const date = occurredAt.slice(0, 10);
      if (counts.has(date)) counts.set(date, counts.get(date) + commitCount);
    }
  }
  return dates.map((date) => ({ date, commits: counts.get(date) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Brisbane" });
  const series = await commitsByDate(lastDays(today));
  for (const theme of Object.keys(THEMES)) await writeFile(`assets/commits-${theme}.svg`, chart(series, theme));
}
