import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "../src/cli.js";
import { colorLabel, isVisibleColor, normalizeColor, parseColor } from "../src/core/color.js";
import { tempProject } from "./temp-project.js";

async function cli(cwd, ...args) {
  let stdout = "";
  let stderr = "";
  const code = await run(args, { cwd, stdout: { write: (s) => (stdout += s) }, stderr: { write: (s) => (stderr += s) } });
  return { code, stdout, stderr };
}

const config = (extra = {}) => JSON.stringify({ tokens: "t.css", ...extra });

describe("색이 아닌 유틸리티와 이름이 겹치는 후보", () => {
  it("divide-x, inset-ring-2, outline-offset-2 같은 후보로는 자동 수정하지 않는다", async () => {
    const jsx =
      '<p className="divide-[#111111] divide-[#222222] inset-ring-[#333333] outline-[#444444] bg-[#555555] bg-[#666666] via-[#777777]" />';
    const css = ".a { @apply divide-[#111111] inset-ring-[#333333]; }";
    const cwd = tempProject({
      "designsnitch.config.json": config(),
      "t.css":
        "@theme { --color-x:#111111; --color-y-reverse:#222222; --color-2:#333333; --color-offset-2:#444444; --color-size-big:#555555; --color-opacity-50:#666666; --color-none:#777777 }",
      "a.jsx": jsx,
      "b.css": css,
    });
    const { stdout } = await cli(cwd, "check", "--fix", "--format", "json");
    const result = JSON.parse(stdout);
    expect(result.fixed).toBe(0);
    expect(result.violations).toHaveLength(9);
    expect(result.violations.every((v) => v.action === "ask")).toBe(true);
    expect(result.decisions.every((d) => d.reasons.includes("class-conflict"))).toBe(true);
    expect(fs.readFileSync(path.join(cwd, "a.jsx"), "utf8")).toBe(jsx);
    expect(fs.readFileSync(path.join(cwd, "b.css"), "utf8")).toBe(css);
  });

  it("이름이 겹치지 않는 divide, outline 색은 그대로 자동 수정한다", async () => {
    const cwd = tempProject({
      "designsnitch.config.json": config(),
      "t.css": "@theme { --color-line:#111111; --color-gray-500:#222222 }",
      "a.jsx": '<p className="divide-[#111111] outline-[#222222] inset-ring-[#111111]" />',
    });
    await cli(cwd, "check", "--fix");
    expect(fs.readFileSync(path.join(cwd, "a.jsx"), "utf8")).toBe(
      '<p className="divide-line outline-gray-500 inset-ring-line" />',
    );
  });
});

describe("클래스가 쓰인 자리", () => {
  it("clsx 의 객체 키와 객체에서 꺼내 부른 함수의 클래스도 자동 수정한다", async () => {
    const cwd = tempProject({
      "designsnitch.config.json": config(),
      "t.css": "@theme { --color-brand:#123456 }",
      "a.jsx":
        'const a = clsx({ "bg-[#123456]": on, [`text-[#123456]`]: on }); const b = utils.cn("text-[#123456]"); const c = twJoin("bg-[#123456]"); const d = { "bg-[#123456]": 1 }; const e = utils.other("bg-[#123456]");',
    });
    const { stdout } = await cli(cwd, "check", "--fix", "--format", "json");
    expect(JSON.parse(stdout).fixed).toBe(3);
    expect(fs.readFileSync(path.join(cwd, "a.jsx"), "utf8")).toBe(
      'const a = clsx({ "bg-brand": on, [`text-[#123456]`]: on }); const b = utils.cn("text-brand"); const c = twJoin("bg-brand"); const d = { "bg-[#123456]": 1 }; const e = utils.other("bg-[#123456]");',
    );
  });
});

describe("검사할 경로", () => {
  const files = { "designsnitch.config.json": config(), "t.css": "@theme { --color-brand:#123456 }", "a.scss": "", "src/a.jsx": "<p />" };

  it.each(["check", "review", "stats", "colors", "sizes"])("%s 는 없는 경로를 주면 2로 끝난다", async (command) => {
    const result = await cli(tempProject(files), command, "src/typo");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("src/typo");
    expect(result.stdout).toBe("");
  });

  it("검사하지 않는 종류의 파일을 직접 주면 2로 끝난다", async () => {
    const result = await cli(tempProject(files), "check", "a.scss");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("a.scss");
  });

  it("있는 디렉터리와 파일은 그대로 검사한다", async () => {
    expect((await cli(tempProject(files), "check", "src", "src/a.jsx", "t.css")).code).toBe(0);
  });
});

describe("설정 파일의 모르는 키", () => {
  it.each([
    [{ pallete: "tailwind" }, '"pallete"', '"palette"'],
    [{ component: { path: "ui", replaces: { a: "A" } } }, '"component"', '"components"'],
    [{ tokens: { file: "t.css", prefers: ["--color-text-"] } }, '"tokens.prefers"', '"tokens.prefer"'],
    [{ components: { path: "ui", replace: { a: "A" } } }, '"components.replace"', '"components.replaces"'],
    [{ components: { path: "ui", replaces: { a: { component: "A", wen: {} } } } }, '"components.replaces.a.wen"', '"components.replaces.a.when"'],
  ])("%j 는 오타를 짚어 주고 2로 끝난다", async (extra, key, suggestion) => {
    const cwd = tempProject({ "designsnitch.config.json": config(extra), "t.css": "@theme { --color-brand:#123456 }", "ui/A.jsx": "" });
    const result = await cli(cwd, "check");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(key);
    expect(result.stderr).toContain(suggestion);
  });

  it("비슷한 키가 없으면 제안 없이 알린다", async () => {
    const cwd = tempProject({ "designsnitch.config.json": config({ somethingElse: 1 }), "t.css": "" });
    const result = await cli(cwd, "check");
    expect(result.code).toBe(2);
    expect(result.stderr).not.toContain("Did you mean");
  });

  it("$schema 와 BOM 은 받아들인다", async () => {
    const cwd = tempProject({
      "designsnitch.config.json": "﻿" + config({ $schema: "x" }),
      "t.css": "@theme { --color-brand:#123456 }",
    });
    expect((await cli(cwd, "check")).code).toBe(0);
  });
});

describe("install", () => {
  it("훅 설정의 모양이 잘못돼 있으면 아무것도 바꾸지 않고 멈춘다", async () => {
    const settings = '{"hooks": {"Stop": {}}}';
    const cwd = tempProject({ ".claude/settings.json": settings });
    const result = await cli(cwd, "install");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("hooks.Stop");
    expect(fs.readFileSync(path.join(cwd, ".claude/settings.json"), "utf8")).toBe(settings);
    expect(fs.existsSync(path.join(cwd, ".claude/skills"))).toBe(false);
  });
});

describe("--version", () => {
  it("버전을 출력하고 0으로 끝난다", async () => {
    const { version } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(await cli(process.cwd(), "--version")).toEqual({ code: 0, stdout: `${version}\n`, stderr: "" });
  });
});

describe("hex 로 바꾸지 않는 색 함수의 알파", () => {
  it("알파가 0이면 보이는 색이 아니다", () => {
    expect(isVisibleColor("hwb(0 0% 0% / 0%)")).toBe(false);
    expect(isVisibleColor("lab(50 0 0 / 0)")).toBe(false);
    expect(isVisibleColor("lab(50 0 0 / 0.5)")).toBe(true);
  });

  it("알파는 키와 따로 읽고, 이름에 한 번만 붙인다", () => {
    expect(parseColor("lab(50 0 0 / 50%)")).toEqual({ key: "lab(50 0 0)", alpha: 0.5, opaque: false });
    expect(colorLabel("LAB(50  0 0 / 0.5)")).toBe("lab(50 0 0 / 0.5)");
    expect(colorLabel("lab(50 0 0)")).toBe("lab(50 0 0)");
    expect(normalizeColor("lab(50 0 0 / 1)")).toBe("lab(50 0 0)");
    expect(colorLabel("lab(50 0 0 / var(--a))")).toBe("lab(50 0 0 / var(--a))");
  });

  it("hsl 의 음수 각도와 turn, rad 단위를 읽는다", () => {
    expect(normalizeColor("hsl(-120 100% 50%)")).toBe("#0000ff");
    expect(normalizeColor("hsl(0.5turn 100% 50%)")).toBe("#00ffff");
    expect(normalizeColor("hsl(3.14159rad 100% 50%)")).toBe("#00ffff");
    expect(normalizeColor("hsl(200grad 100% 50%)")).toBe("#00ffff");
  });
});

describe("전역 선택자와 함께 적힌 토큰", () => {
  it(":root, .dark 에 선언한 색과 radius 를 토큰으로 읽는다", async () => {
    const cwd = tempProject({
      "designsnitch.config.json": config(),
      "t.css": '@import "tailwindcss"; :root, .dark { --color-both:#445566; --radius-card:8px } .dark { --color-only-dark:#778899 }',
      "a.jsx": '<p style={{ color: "#445566", borderRadius: 8, background: "#778899" }} />',
    });
    const { stdout } = await cli(cwd, "check", "--fix", "--format", "json");
    const result = JSON.parse(stdout);
    expect(result.fixed).toBe(2);
    expect(fs.readFileSync(path.join(cwd, "a.jsx"), "utf8")).toBe(
      '<p style={{ color: "var(--color-both)", borderRadius: "var(--radius-card)", background: "#778899" }} />',
    );
  });
});
