import { expect, it } from "vitest";
import { run } from "../src/cli.js";
import { tempProject } from "./temp-project.js";

function project(extra = {}) {
  return tempProject({
    "designsnitch.config.json": JSON.stringify({
      tokens: "theme.css",
      components: { path: "ui", replaces: {
        button: "Button",
        input: [{ component: "Input", when: { type: ["text", null] } }, { component: "Search", when: { type: ["search"] } }],
      } },
    }),
    "theme.css": "@theme { --color-primary:#abc; --color-alt:#aabbcc } :root { --color-plain:#abcdef }",
    "ui/index.tsx": "export const Button = () => <button/>;",
    "a.tsx": [
      'import { Button as Save } from "./ui";',
      '<Save className="hover:bg-primary/80 border-[#abc] text-plain" />;',
      '<button style={{ color: "var(--color-alt)", background:"#aabbcc" }} />;',
      '<Search />; <input type="file" />; <input type={t} />;',
      'cn("bg-(--color-plain)", "text-primary");',
      'const data = ["#123456", "bg-primary"];',
    ].join("\n"),
    "b.css": '.card { @apply bg-primary text-[#fff]; color:var(--color-plain); content:"var(--color-alt)"; }',
    ...extra,
  });
}

async function stats(cwd, ...args) {
  let out = "", err = "";
  const code = await run(["stats", ...args], {
    cwd, stdout: { write: s => (out += s) }, stderr: { write: s => (err += s) },
  });
  return { code, out, err };
}

it("counts token uses, raw values, matched tags, aliases, and duplicate values", async () => {
  const { code, out } = await stats(project(), "--format", "json");
  expect(code).toBe(0);
  expect(JSON.parse(out)).toMatchObject({
    colors: { tokens: 6, direct: 3, distinct: 2, percent: 66.7 },
    components: { shared: 2, raw: 2, percent: 50 },
    duplicates: [{ value: "#aabbcc", names: ["--color-primary", "--color-alt"] }],
  });
});

it("uses the requested paths and reports missing denominators as null", async () => {
  const { out } = await stats(project(), "ui", "--format", "json");
  expect(JSON.parse(out)).toMatchObject({
    colors: { tokens: 0, direct: 0, percent: null }, components: { shared: 0, raw: 0, percent: null },
  });
  expect((await stats(project(), "b.css", "--lang", "ko")).out).toContain("66.7%");
  expect((await stats(project(), "b.css", "--lang", "en")).out).toContain("2/3");
});

it("honors prefixes and skips malformed files with visible notices", async () => {
  const { out } = await stats(project({
    "theme.css": '@import "tailwindcss" prefix(tw); @theme { --color-brand:#fff } :root { --color-ink:#123456 }',
    "a.tsx": '<p className="tw:bg-brand bg-brand tw:bg-ink" style={{color:"var(--tw-color-brand)", background:"var(--color-ink)"}} />',
    "b.css": ".card {",
    "bad.jsx": "<x",
  }), "--format", "json");
  const result = JSON.parse(out);
  expect(result.colors).toMatchObject({ tokens: 3, direct: 0, percent: 100 });
  expect(result.problems).toHaveLength(2);
});
