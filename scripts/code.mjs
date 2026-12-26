// Draws a pie (parts of the code), a donut (languages) and bars (each project), in light and dark.
// It downloads the public projects and counts their lines, so the charts stay current.
// To feature another project, add it to PROJECTS.
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LOGIN = "razucodes";
const PROJECTS = [
  ["SEQ Beach Check", "seq-beach-check"],
  ["Support Desk", "support-desk"],
  ["Uptime Desk", "uptime-desk"],
];
const PARTS = ["Front end", "Server", "Tests", "Setup"];
const THEMES = {
  light: { bar: "#7d8c1c", text: "#1f2328", muted: "#59636e", grid: "#d1d9e0", slices: ["#7d8c1c", "#2a78d6", "#eb6834", "#4a3aa7"] },
  dark: { bar: "#c6d15f", text: "#f0f6fc", muted: "#9198a1", grid: "#30363d", slices: ["#98a62c", "#3987e5", "#d95926", "#9085e9"] },
};

/** Which part a file belongs to, or null for files that aren't counted (docs, configuration, images). */
function partOf(file) {
  if (/\.(png|ico|svg|jpg|md)$|package-lock\.json$/.test(file)) return null;
  if (/^(tests|e2e)\/|\.(test|spec)\.tsx?$/.test(file)) return "Tests";
  if (/^src\/(server|shared)\//.test(file)) return "Server";
  if (/^src\/|^index\.html$/.test(file)) return "Front end";
  if (/^(\.github|monitoring|scripts)\/|^Dockerfile$|^docker-compose|^render\.yaml$/.test(file)) return "Setup";
  return null;
}

const LANGUAGES = ["TypeScript", "CSS", "SQL", "Other"];
const languageOf = (file) =>
  /\.m?tsx?$/.test(file) ? "TypeScript" : file.endsWith(".css") ? "CSS" : file.endsWith(".sql") ? "SQL" : "Other";

async function count(repo) {
  const dir = join(await mkdtemp(join(tmpdir(), "code-")), repo);
  execFileSync("git", ["clone", "-q", "--depth", "1", `https://github.com/${LOGIN}/${repo}.git`, dir]);
  const files = execFileSync("git", ["-C", dir, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
  const lines = Object.fromEntries(PARTS.map((p) => [p, 0]));
  const languages = Object.fromEntries(LANGUAGES.map((l) => [l, 0]));
  for (const file of files) {
    const part = partOf(file);
    if (!part) continue;
    const n = (await readFile(join(dir, file), "utf8")).split("\n").length - 1;
    lines[part] += n;
    languages[languageOf(file)] += n;
  }
  return { lines, languages };
}

function chart(projects, theme) {
  const c = THEMES[theme];
  const max = Math.max(...projects.flatMap((p) => Object.values(p.lines)));
  const [LEFT, TOP, ROW, BAR] = [110, 74, 34, 18];
  const column = (760 - LEFT) / projects.length;
  const width = column - 86;
  const bottom = TOP + ROW * (PARTS.length - 1) + BAR;

  const names = PARTS.map((part, r) => `<text x="0" y="${TOP + r * ROW + 15}" fill="${c.text}">${part}</text>`);
  const panels = projects.flatMap(({ name, lines }, i) => {
    const x = Math.round(LEFT + i * column);
    return [
      `<text x="${x}" y="58" fill="${c.muted}">${name}</text>`,
      ...PARTS.map((part, r) => {
        const y = TOP + r * ROW;
        const w = lines[part] ? Math.max(4, Math.round((lines[part] / max) * width)) : 0;
        const bar = w ? `<path fill="${c.bar}" d="M${x} ${y}h${w - 3}a3 3 0 0 1 3 3v${BAR - 6}a3 3 0 0 1-3 3h${3 - w}z"/>` : "";
        return `${bar}<text x="${x + w + 7}" y="${y + 15}" font-size="16" fill="${w ? c.text : c.muted}">${w ? lines[part].toLocaleString("en") : "none"}</text>`;
      }),
      `<path d="M${x} ${TOP - 4}V${bottom + 4}" stroke="${c.grid}"/>`,
    ];
  });
  const label = projects.map((p) => `${p.name}: ${PARTS.map((part) => `${part.toLowerCase()} ${p.lines[part]}`).join(", ")}`).join(". ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 ${bottom + 58}" role="img" aria-label="Lines of code by part. ${label}." font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="17">
  <text x="0" y="20" font-size="20" font-weight="700" fill="${c.text}">Where the code goes</text>
  ${[...names, ...panels].join("\n  ")}
  <text x="0" y="${bottom + 46}" font-size="15" fill="${c.muted}">Lines of code. Setup is Docker, CI, monitoring and scripts.</text>
</svg>
`;
}

/** One pie, or a donut when `inner` is set, with a legend to its right. `slices` is [[name, lines]]. */
function pie(x, title, slices, inner, c) {
  const [R, CX, CY] = [82, x + 84, 134];
  const total = slices.reduce((sum, [, n]) => sum + n, 0);
  const percent = (n) => (n && n / total < 0.01 ? "<1%" : `${Math.round((n / total) * 100)}%`);
  const point = (r, turn) => {
    const a = (turn - 0.25) * 2 * Math.PI;
    return `${(CX + r * Math.cos(a)).toFixed(2)} ${(CY + r * Math.sin(a)).toFixed(2)}`;
  };
  let start = 0;
  const paths = slices.map(([, n], i) => {
    if (!n) return "";
    const end = start + Math.min(n / total, 0.9999);
    const large = end - start > 0.5 ? 1 : 0;
    const outer = `A${R} ${R} 0 ${large} 1 ${point(R, end)}`;
    const d = inner
      ? `M${point(R, start)}${outer}L${point(inner, end)}A${inner} ${inner} 0 ${large} 0 ${point(inner, start)}Z`
      : `M${CX} ${CY}L${point(R, start)}${outer}Z`;
    start = end;
    return `<path d="${d}" fill="${c.slices[i]}"/>`;
  }).join("");
  // The gaps between slices are cut out, so they show whatever is behind the chart.
  let turn = 0;
  const cuts = slices.map(([, n]) => {
    const line = `<path d="M${CX} ${CY}L${point(R + 2, turn)}" stroke="#000" stroke-width="2"/>`;
    turn += n / total;
    return line;
  }).join("");
  const id = inner ? "donut" : "pie";
  const centre = inner
    ? `<text x="${CX}" y="${CY + 5}" text-anchor="middle" font-size="26" font-weight="700" fill="${c.text}">${percent(slices[0][1])}</text>` +
      `<text x="${CX}" y="${CY + 24}" text-anchor="middle" font-size="14" fill="${c.muted}">${slices[0][0]}</text>`
    : "";
  const legend = slices.map(([name, n], i) => {
    const y = CY - (slices.length * 34) / 2 + i * 34;
    return `<rect x="${x + 190}" y="${y + 5}" width="14" height="14" fill="${c.slices[i]}"/>` +
      `<text x="${x + 212}" y="${y + 18}" fill="${c.text}">${name}</text>` +
      `<text x="${x + 350}" y="${y + 18}" text-anchor="end" font-weight="600" fill="${c.text}">${percent(n)}</text>`;
  }).join("");
  return `<text x="${x}" y="20" font-size="20" font-weight="700" fill="${c.text}">${title}</text>
  <mask id="${id}" maskUnits="userSpaceOnUse" x="${x}" y="40" width="190" height="190"><rect x="${x}" y="40" width="190" height="190" fill="#fff"/>${cuts}</mask>
  <g mask="url(#${id})">${paths}</g>${centre}${legend}`;
}

function shares(projects, theme) {
  const c = THEMES[theme];
  const sum = (key, names) => names.map((name) => [name, projects.reduce((n, p) => n + p[key][name], 0)]);
  const [parts, languages] = [sum("lines", PARTS), sum("languages", LANGUAGES)];
  const say = (slices) => slices.map(([name, n]) => `${name} ${n}`).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 226" role="img" aria-label="Lines of code in my projects. By part: ${say(parts)}. By language: ${say(languages)}." font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="17">
  ${pie(0, "My code by part", parts, 0, c)}
  ${pie(405, "My code by language", languages, 54, c)}
</svg>
`;
}

const projects = [];
for (const [name, repo] of PROJECTS) projects.push({ name, ...(await count(repo)) });
for (const theme of Object.keys(THEMES)) {
  await writeFile(`assets/code-${theme}.svg`, chart(projects, theme));
  await writeFile(`assets/shares-${theme}.svg`, shares(projects, theme));
}
