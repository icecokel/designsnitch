import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { run } from "../src/cli.js";
import { tempProject } from "./temp-project.js";

const source = '<p className="text-[#abc] bg-[#123456]" />;\n'.repeat(6);
function project() {
  return tempProject({
    "designsnitch.config.json": '{"tokens":"theme.css"}',
    "theme.css": "@theme { --color-text-main:#abc; --color-alt:#aabbcc; --color-brand:#123456 }",
    "a.tsx": source,
    "b.jsx": '<p className="text-[#aabbcc]" />',
    "c.css": ".a { color:#abc }",
    "d.ts": 'const data = ["#abc"];',
  });
}

async function review(cwd, ...args) {
  let out = "", err = "";
  const code = await run(["review", "--format", "json", ...args], {
    cwd, stdout: { write: s => (out += s) }, stderr: { write: s => (err += s) },
  });
  return { code, err, ...JSON.parse(out || "{}") };
}

const select = ["--select", "decision-1=text-text-main"];
it("previews all uses, applies approved groups only and rechecks", async () => {
  const cwd = project();
  const list = await review(cwd);
  expect(list.decisions.map(d => d.uses)).toEqual([7, 1]);
  expect(list.decisions[0].recommended).toBe("text-text-main");
  const choices = [...select, "--select", "decision-2=var(--color-alt)"];
  const plan = await review(cwd, ...choices);
  expect(plan.changes).toHaveLength(8);
  expect(fs.readFileSync(path.join(cwd, "a.tsx"), "utf8")).toBe(source);
  const applied = await review(cwd, ...choices, "--apply", plan.approval);
  expect(applied).toMatchObject({ code: 0, applied: 8, summary: { errors: 7 } });
  expect(fs.readFileSync(path.join(cwd, "a.tsx"), "utf8")).toBe(source.replaceAll("text-[#abc]", "text-text-main"));
  expect(fs.readFileSync(path.join(cwd, "b.jsx"), "utf8")).toContain("text-text-main");
  expect(fs.readFileSync(path.join(cwd, "c.css"), "utf8")).toContain("var(--color-alt)");
  expect(fs.readFileSync(path.join(cwd, "d.ts"), "utf8")).toContain("#abc");
  expect((await review(cwd, ...choices, "--apply", plan.approval)).code).toBe(2);
});

it("rejects stale previews, unsafe groups and non-candidates before writing", async () => {
  const cwd = project();
  const { approval } = await review(cwd, ...select);
  expect(approval).toBeTruthy();
  fs.appendFileSync(path.join(cwd, "b.jsx"), "\n// edit");
  expect((await review(cwd, ...select, "--apply", approval)).code).toBe(2);
  for (const args of [["--select", "decision-1=text-other"], ["--select", "decision-3=var(--color-alt)"],
    [...select, ...select], ["--apply", approval], [...select, "--fix"]]) {
    expect((await review(cwd, ...args)).code).toBe(2);
  }
  expect(fs.readFileSync(path.join(cwd, "a.tsx"), "utf8")).toBe(source);
});

it("restricts a choice to the reviewed paths and candidate", async () => {
  const cwd = project();
  const plan = await review(cwd, "a.tsx", ...select);
  expect(plan.changes).toHaveLength(6);
  expect((await review(cwd, ...select, "--apply", plan.approval)).code).toBe(2);
  expect((await review(cwd, "a.tsx", "--select", "decision-1=text-alt", "--apply", plan.approval)).code).toBe(2);
  expect((await review(cwd, "a.tsx", ...select, "--apply", plan.approval)).applied).toBe(6);
  expect(fs.readFileSync(path.join(cwd, "b.jsx"), "utf8")).toContain("#aabbcc");
});

it("can review radius tokens in a project without color tokens", async () => {
  const cwd = tempProject({
    "designsnitch.config.json": '{"tokens":"theme.css"}',
    "theme.css": "@theme { --radius-small:8px; --radius-card:8px }",
    "a.tsx": '<p className="rounded-[8px]" />',
  });
  const args = ["--select", "decision-1=rounded-card"];
  const preview = await review(cwd, ...args);
  expect(preview.approval).toBeTruthy();
  expect((await review(cwd, ...args, "--apply", preview.approval)).applied).toBe(1);
  expect(fs.readFileSync(path.join(cwd, "a.tsx"), "utf8")).toContain("rounded-card");
});
