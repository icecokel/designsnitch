import { expect, it } from "vitest";
import { check } from "../src/check.js";
import { loadConfig } from "../src/config.js";
import { tempProject } from "./temp-project.js";

function project(replaces, source = "") {
  return tempProject({
    "designsnitch.config.json": JSON.stringify({ tokens: "tokens.css", components: { path: "ui", replaces } }),
    "tokens.css": "@theme { --color-brand:#123456 }",
    "ui/index.ts": "export {};",
    "a.tsx": source,
  });
}

it("filters per candidate, keeps unknown props separate and skips unsupported inputs", async () => {
  const cwd = project({
    input: [
      { component: "Input", when: { type: ["text", null] } },
      { component: "SearchInput", when: { type: ["search"] } },
    ],
    button: [
      { component: "IconButton", children: "icon-only" },
      { component: "Button", children: "other" },
    ],
  }, [
    '<input type="search" />;', '<input />;', '<input type="file" />;', "<input type={kind} />;",
    "<input {...props} />;", "<button><SearchIcon /></button>;", "<button>Save</button>;",
    "<button>{child}</button>;", "<button><svg /></button>;", '<input {...props} type="search" />;',
  ].join("\n"));
  const result = await check({ cwd, config: loadConfig(cwd) });
  expect(result.designSystem.components).toBe(4);
  expect(result.violations.map(v => [v.line, v.action, v.candidates])).toEqual([
    [1, "migrate", ["SearchInput"]], [2, "migrate", ["Input"]],
    [4, "ask", ["Input", "SearchInput"]], [5, "ask", ["Input", "SearchInput"]],
    [6, "migrate", ["IconButton"]], [7, "migrate", ["Button"]],
    [8, "ask", ["IconButton", "Button"]], [9, "migrate", ["IconButton"]],
    [10, "ask", ["SearchInput"]],
  ]);
  expect(result.violations[0].message).not.toMatch(/\bInput\b/);
  expect(result.violations[5].message).not.toContain("IconButton");
});

it("separates static and uncertain decisions with the same candidate list", async () => {
  const cwd = project({ button: ["Button", { component: "Alt" }] }, "<button/>; <button {...props}/>;");
  const result = await check({ cwd, config: loadConfig(cwd) });
  expect(result.decisions.map(d => d.reasons)).toEqual([
    ["multiple-candidates"], ["multiple-candidates", "dynamic-props"],
  ]);
});

it.each([[{ component: "Button", children: "text" }], [{ component: "Button", when: { type: 1 } }], [["Bad"]], [null]])(
  "rejects invalid entries: %j", entry => {
    expect(() => loadConfig(project({ button: [entry] }))).toThrow("components.replaces.button");
  },
);
