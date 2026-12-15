import fs from "node:fs";
import path from "node:path";
import { ESLint } from "eslint";
import { expect, it } from "vitest";
import { run } from "../src/cli.js";
import designsnitch from "../src/index.js";
import { tempProject } from "./temp-project.js";

const jsx = '<p className="tw-bg-[#123456] hover:tw-text-[#123456]" />';
const fixed = '<p className="tw-bg-brand hover:tw-text-brand" />';

function project(extra = {}) {
  return tempProject({
    "designsnitch.config.json": JSON.stringify({ tokens: "app.css" }),
    "app.css": "@tailwind base; @tailwind utilities;",
    "tailwind.config.js": `module.exports = {
      prefix: "tw-", content: [],
      theme: { extend: { colors: { brand: "#123456", none: "#abcdef" } } },
    };`,
    "a.jsx": jsx,
    ...extra,
  });
}

async function cli(cwd, ...args) {
  let stdout = "";
  const code = await run([...args, "--format", "json"], {
    cwd, stdout: { write: chunk => (stdout += chunk) }, stderr: { write: s => { throw Error(s); } },
  });
  return { code, ...JSON.parse(stdout) };
}

it("v3 접두어와 variant를 그대로 두고 check --fix와 stats가 같은 두 곳을 본다", async () => {
  const cwd = project();
  const before = await cli(cwd, "check");
  expect(before.violations.map(v => [v.action, v.recommended])).toEqual([
    ["replace", "tw-bg-brand"], ["replace", "tw-text-brand"],
  ]);
  expect((await cli(cwd, "stats")).colors).toMatchObject({ tokens: 0, direct: 2, percent: 0 });
  expect(await cli(cwd, "check", "--fix")).toMatchObject({ code: 0, fixed: 2 });
  expect(fs.readFileSync(path.join(cwd, "a.jsx"), "utf8")).toBe(fixed);
  expect((await cli(cwd, "stats")).colors).toMatchObject({ tokens: 2, direct: 0, percent: 100 });
});

it("v3 설정 파일을 직접 읽는 ESLint도 접두어를 보존한다", async () => {
  const cwd = project({ "designsnitch.config.json": '{"tokens":"tailwind.config.js"}' });
  const eslint = new ESLint({
    cwd, fix: true, overrideConfigFile: true,
    overrideConfig: [
      { files: ["**/*.jsx"], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
      designsnitch.configs.recommended,
    ],
  });
  const [result] = await eslint.lintFiles(["a.jsx"]);
  expect(result.output).toBe(fixed);
  expect(result.messages).toEqual([]);
});

it("설정한 접두어만 떼어 @apply와 JSX의 충돌을 판정한다", async () => {
  const cwd = project({
    "a.jsx": '<p className="tw-bg-[#abcdef] bg-[#123456] other-text-[#123456] tw-bg-none bg-brand" />',
    "b.css": ".box { @apply tw-ring-offset-[#123456] tw-bg-[#abcdef]; }",
  });
  const result = await cli(cwd, "check", "--fix");
  expect(result.fixed).toBe(1);
  expect(fs.readFileSync(path.join(cwd, "b.css"), "utf8")).toBe(".box { @apply tw-ring-offset-brand tw-bg-[#abcdef]; }");
  expect(result.decisions.find(d => d.subject === "#abcdef")).toMatchObject({ uses: 2, reasons: ["class-conflict"] });
  expect(result.violations.every(v => v.action === "ask")).toBe(true);
  expect((await cli(cwd, "stats")).colors).toMatchObject({ tokens: 1, direct: 2 });
});

it("프리셋이 지정한 접두어가 있어도 용도에 맞는 토큰을 추천한다", async () => {
  const cwd = project({
    "tailwind.config.js": `module.exports = {
      presets: [{ prefix: "my-ui-" }],
      theme: { extend: { colors: { neutral: "#123456", "text-main": "#123456" } } },
    };`,
    "a.jsx": '<p className="hover:my-ui-text-[#123456]" />',
  });
  expect((await cli(cwd, "check")).decisions[0].recommended).toBe("my-ui-text-text-main");
});

it("stats는 프로젝트가 프리셋의 접두어를 덮어쓰면 최종 접두어로만 집계한다", async () => {
  const cwd = project({
    "tailwind.config.js": `module.exports = {
      presets: [{ prefix: "old-" }], prefix: "tw-",
      theme: { extend: { colors: { brand: "#123456" } } },
    };`,
    "a.jsx": '<p className="tw-bg-[#123456] hover:tw-text-brand/80 old-bg-brand bg-[#123456]" />',
  });
  expect((await cli(cwd, "stats")).colors).toEqual({ tokens: 1, direct: 1, distinct: 1, percent: 50 });
});
