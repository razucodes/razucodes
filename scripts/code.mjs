// Draws a chart of how much code each project has in each part, in light and dark.
// It downloads the public projects and counts their lines, so the chart stays current.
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
  light: { bar: "#7d8c1c", text: "#1f2328", muted: "#59636e", grid: "#d1d9e0" },
  dark: { bar: "#c6d15f", text: "#f0f6fc", muted: "#9198a1", grid: "#30363d" },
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

async function count(repo) {
  const dir = join(await mkdtemp(join(tmpdir(), "code-")), repo);
  execFileSync("git", ["clone", "-q", "--depth", "1", `https://github.com/${LOGIN}/${repo}.git`, dir]);
  const files = execFileSync("git", ["-C", dir, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
  const lines = Object.fromEntries(PARTS.map((p) => [p, 0]));
  for (const file of files) {
    const part = partOf(file);
    if (part) lines[part] += (await readFile(join(dir, file), "utf8")).split("\n").length - 1;
  }
  return lines;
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

const projects = [];
for (const [name, repo] of PROJECTS) projects.push({ name, lines: await count(repo) });
for (const theme of Object.keys(THEMES)) await writeFile(`assets/code-${theme}.svg`, chart(projects, theme));
