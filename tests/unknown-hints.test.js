import { describe, expect, it } from "vitest";
import { check } from "../src/check.js";
import { loadConfig } from "../src/config.js";
import { nearestColors, oklabDistance } from "../src/core/near.js";
import { tempProject } from "./temp-project.js";

const TOKENS = [
  '@import "tailwindcss";',
  ":root {",
  "  --chart-axis-muted: #929090;",
  "  --spacing-x: 4px;",
  "}",
  "@theme {",
  "  --color-primary: #3b82f6;",
  "  --color-violet: #8b5cf5;",
  "  --color-ink: #111111;",
  "}",
  "",
].join("\n");

async function run(files, lang = "en") {
  const cwd = tempProject({
    "designsnitch.config.json": JSON.stringify({ tokens: "app/globals.css" }),
    "app/globals.css": TOKENS,
    ...files,
  });
  return check({ cwd, config: loadConfig(cwd), lang });
}

const brief = ({ violations }) => violations.map((v) => [v.rule, v.found, v.action, v.candidates.join("|")]);

describe("색의 거리", () => {
  it("거의 같은 색은 가깝고 다른 색은 멀다", () => {
    expect(oklabDistance("#8b5cf6", "#8b5cf5")).toBeLessThan(0.005);
    expect(oklabDistance("#8b5cf6", "#3b82f6")).toBeGreaterThan(0.05);
    expect(oklabDistance("#000000", "#ffffff")).toBeCloseTo(1, 2);
  });

  it("가까운 순서로, 기준 안에 있는 것만 고른다", () => {
    const colors = new Map([["#8b5cf5", ["--color-violet"]], ["#8b5cf0", ["--color-violet-2"]], ["#111111", ["--color-ink"]]]);
    expect(nearestColors(colors, "#8B5CF6").map((n) => n.color)).toEqual(["#8b5cf5", "#8b5cf0"]);
    expect(nearestColors(colors, "#ff0000")).toEqual([]);
  });
});

describe("토큰에 없는 색에 다음에 볼 것을 붙인다", () => {
  it("가까운 토큰이 있으면 후보로 보여주되 바꾸지는 않는다", async () => {
    const result = await run({
      "src/a.jsx": 'export const A = () => <p className="bg-[#8B5CF6]" style={{ color: "#8B5CF6" }} />;\n',
      "src/a.css": ".a { color: #8B5CF6; }\n",
    });

    expect(brief(result)).toEqual([
      ["color-unknown", "#8B5CF6", "ask", "var(--color-violet)"],
      ["color-unknown", "bg-[#8B5CF6]", "ask", "bg-violet"],
      ["color-unknown", "#8B5CF6", "ask", "var(--color-violet)"],
    ]);
    expect(result.violations[1].message).toBe(
      "The color of bg-[#8B5CF6] is not in the tokens. The closest token is --color-violet (#8b5cf5). Candidate: bg-violet. Using it changes the color.",
    );
    expect(result.decisions.map((d) => d.reasons)).toEqual([["no-token", "near-token"], ["no-token", "near-token"]]);
    expect(result.summary).toMatchObject({ errors: 0, warnings: 3 });
  });

  it("같은 값의 CSS 변수가 있으면 그것을 알린다", async () => {
    const result = await run({
      "src/a.jsx": 'export const A = () => <p className="text-[#929090]" style={{ color: "#929090" }} />;\n',
      "src/a.css": ".a { color: #929090; }\n",
    });

    expect(brief(result)).toEqual([
      ["color-unknown", "#929090", "ask", "var(--chart-axis-muted)"],
      ["color-unknown", "text-[#929090]", "ask", "text-(--chart-axis-muted)"],
      ["color-unknown", "#929090", "ask", "var(--chart-axis-muted)"],
    ]);
    expect(result.violations[0].message).toBe(
      "The color #929090 is not in the tokens, but the CSS variable --chart-axis-muted has the same value. Candidate: var(--chart-axis-muted)",
    );
    expect(result.decisions.map((d) => d.reasons)).toEqual([["no-token", "existing-variable"], ["no-token", "existing-variable"]]);
  });

  it("가까운 것도 같은 변수도 없으면 전처럼 알린다", async () => {
    const result = await run({ "src/a.jsx": 'export const A = () => <p className="bg-[#ff0000]" />;\n' });

    expect(brief(result)).toEqual([["color-unknown", "bg-[#ff0000]", "ask", ""]]);
    expect(result.violations[0].message).toBe("The color of bg-[#ff0000] is not in the tokens.");
  });
});

describe("문자열 전체가 색인 값", () => {
  it("배열이나 색을 뜻하지 않는 이름의 키에 있어도 검사한다", async () => {
    const result = await run({
      "src/chart.ts": [
        'export const PALETTE = ["#3B82F6", "#ff0000"];',
        'export const series = { primary: "#3b82f6", label: "Sales" };',
        'export const pick = (on: boolean) => (on ? "#3B82F6" : "rgb(255, 0, 0)");',
        "",
      ].join("\n"),
    });

    expect(brief(result)).toEqual([
      ["color-use-token", "#3B82F6", "ask", "var(--color-primary)"],
      ["color-unknown", "#ff0000", "ask", ""],
      ["color-use-token", "#3b82f6", "ask", "var(--color-primary)"],
      ["color-use-token", "#3B82F6", "ask", "var(--color-primary)"],
      ["color-unknown", "rgb(255, 0, 0)", "ask", ""],
    ]);
    expect(result.decisions.find((d) => d.rule === "color-use-token").reasons).toEqual(["not-a-style"]);
    expect(result.unchecked).toEqual({ colors: 0, files: 0 });
  });

  it("색이 아닐 수 있는 자리는 보지 않는다", async () => {
    const result = await run({
      "src/a.tsx": [
        'export const A = () => <a href="#add" id="#bed">x</a>;',
        'export const link = { href: "#fff", id: "#abc", url: "#face" };',
        'export const name = "white";',
        'const map = { "#3b82f6": 1 };',
        'export const text = "see #3B82F6 here";',
        "",
      ].join("\n"),
    });

    expect(brief(result)).toEqual([]);
    // 위반으로 내지 않은 것은 전처럼 개수로만 센다. 색처럼 생긴 문자열 일곱 개다.
    expect(result.unchecked).toEqual({ colors: 7, files: 1 });
  });
});
