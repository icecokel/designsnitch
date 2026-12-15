import fs from "node:fs";
import path from "node:path";
import { ESLint } from "eslint";
import { expect, it } from "vitest";
import { run } from "../src/cli.js";
import designsnitch from "../src/index.js";
import { tempProject } from "./temp-project.js";

async function fix(tokens, jsx, css, expectedJsx = jsx, expectedCss = css) {
  const cwd = tempProject({
    "designsnitch.config.json": JSON.stringify({ tokens: "tokens.css" }),
    "tokens.css": tokens, "a.jsx": jsx, "a.css": css,
  });
  const eslint = new ESLint({
    cwd, fix: true, overrideConfigFile: true,
    overrideConfig: [
      { files: ["**/*.jsx"], languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
      designsnitch.configs.recommended,
    ],
  });
  const [result] = await eslint.lintFiles(["a.jsx"]);
  let stdout = "";
  await run(["check", "--fix", "--format", "json"], {
    cwd, stdout: { write: (s) => (stdout += s) }, stderr: { write: (s) => { throw Error(s); } },
  });
  expect(fs.readFileSync(path.join(cwd, "a.jsx"), "utf8")).toBe(expectedJsx);
  expect(fs.readFileSync(path.join(cwd, "a.css"), "utf8")).toBe(expectedCss);
  expect(result.output ?? jsx).toBe(expectedJsx);
  return JSON.parse(stdout);
}

it("leaves scoped radius and font overrides for review", async () => {
  const result = await fix(
    "@theme { --radius-card:8px; --text-body:14px } .dark { --radius-card:16px } @media (width > 30rem) { :root { --text-body:18px } }",
    '<p className="rounded-[8px]" style={{ fontSize:14 }} />',
    ".box { @apply rounded-[8px]; font-size:14px; border-radius:8px }",
  );
  expect(result.violations).toHaveLength(5);
  expect(result.decisions.every(d => d.reasons.includes("themed-token"))).toBe(true);
});

it("prefixes only theme variables", async () => {
  await fix(
    '@import "tailwindcss" prefix(tw); :root { --color-review:#123456; --radius-card:8px } @theme { --text-body:14px; --color-brand:#abcdef }',
    '<p style={{ color:"#123456", borderRadius:8, fontSize:14 }} />',
    ".box { color:#123456; background:#abcdef; border-radius:8px }",
    '<p style={{ color:"var(--color-review)", borderRadius:"var(--radius-card)", fontSize:"var(--tw-text-body)" }} />',
    ".box { color:var(--color-review); background:var(--tw-color-brand); border-radius:var(--radius-card) }",
  );
});

it("never auto-applies names that collide with built-in utilities", async () => {
  const result = await fix(
    "@theme { --color-none:#123456; --color-center:#abcdef; --radius-full:8px }",
    '<p className="bg-[#123456] text-[#abcdef] rounded-[8px]" />',
    ".box { @apply bg-[#123456] rounded-[8px]; }",
  );
  expect(result.violations).toHaveLength(5);
  expect(result.decisions.every(d => d.reasons.includes("class-conflict"))).toBe(true);
});

it("does not rewrite data, even if a string resembles a utility", async () => {
  await fix(
    "@theme { --color-brand:#123456; --radius-card:8px }",
    'const id = "bg-[#123456]"; const item = <p data-id="event-[#123456]" title="bg-[#123456]" id={"rounded-[8px]"} className="event-[#123456]" />;',
    "",
  );
});

it("leaves special color names and embedded utility fragments unchanged", async () => {
  await fix(
    "@theme { --color-current:#123456; --color-brand:#abcdef; --radius-card:8px }",
    '<p className="text-[#123456] bg-[#abcdef]-suffix rounded-[8px]-extra" />',
    ".box { @apply text-[#123456]; }",
  );
});

it("fixes classes passed to tv and cx, including variants and slots", async () => {
  await fix(
    "@theme { --color-brand:#123456; --radius-card:8px }",
    'const card = tv({ base: "bg-[#123456]", slots: { title: ["rounded-[8px]"] }, variants: { tone: { on: "hover:text-[#123456]" } } }); const a = cx("p-1", on && "bg-[#123456]");',
    "",
    'const card = tv({ base: "bg-brand", slots: { title: ["rounded-card"] }, variants: { tone: { on: "hover:text-brand" } } }); const a = cx("p-1", on && "bg-brand");',
  );
});
