import { createHash } from "node:crypto";
import fs from "node:fs";
import { check } from "./check.js";
import { planReplacements, writePlan } from "./fix.js";
import { messages } from "./messages.js";

// 순서로 붙인 decision-N은 한 번의 검사에서만 의미가 있다.
// 실제 적용은 선택, 위치, 대상 파일의 전체 내용까지 미리 보기와 같아야 한다.
export async function review({ cwd, config, paths, lang, select, apply }) {
  const options = { cwd, config, paths, lang };
  const result = await check({ ...options, includeMembers: true, reportMissingColors: false });
  const m = messages(lang);
  if (result.problems.length || result.violations.some(v => v.action === "repair")) {
    throw new Error([m.reviewBlocked, ...result.problems].join("\n"));
  }
  const eligible = result.decisions.filter(({ members }) =>
    members.every(v => v.messageId === "useToken" && v.candidates.length > 1),
  );
  if (!select.length && apply === undefined) {
    return { decisions: eligible.map(({ members, ...decision }) => decision) };
  }

  const seen = new Set();
  const changes = [];
  for (const choice of select) {
    const index = choice.indexOf("=");
    const id = choice.slice(0, index);
    const candidate = choice.slice(index + 1);
    const group = eligible.find(d => d.id === id);
    if (index < 1 || seen.has(id) || !group?.candidates.includes(candidate)) {
      throw new Error(m.badChoice(choice));
    }
    seen.add(id);
    for (const { file, line, column, endLine, endColumn, found } of group.members) {
      changes.push({ id, file, line, column, endLine, endColumn, found, candidate });
    }
  }
  if (!changes.length) throw new Error(m.reviewStale);

  const plan = planReplacements(cwd, changes.map(change => ({
    ...change, action: "replace", candidates: [change.candidate],
  })));
  if (plan.reduce((n, file) => n + file.count, 0) !== changes.length) throw new Error(m.reviewStale);
  const hash = createHash("sha256").update(JSON.stringify([cwd, paths, config, changes]));
  const targets = new Set();
  for (const { target, original } of plan) {
    const real = fs.realpathSync(target);
    if (targets.has(real)) throw new Error(m.reviewStale);
    targets.add(real);
    hash.update(JSON.stringify([real, original]));
  }
  const approval = hash.digest("hex");
  if (apply === undefined) return { changes, approval };
  if (apply !== approval) throw new Error(m.reviewStale);
  const applied = writePlan(plan);
  const { summary } = await check(options);
  return { applied, summary };
}

export function formatReview(result, lang) {
  const m = messages(lang);
  if (result.decisions) {
    if (!result.decisions.length) return m.reviewEmpty + "\n";
    const rows = result.decisions.map(({ id, subject, uses, files, candidates, recommended }) =>
      `${id}  ${subject}  ${m.usage({ uses, files })}\n  ${candidates.join(", ")}${recommended ? m.reviewRecommended(recommended) : ""}`,
    );
    return [...rows, m.reviewHelp, ""].join("\n");
  }
  if (result.changes) {
    const rows = result.changes.map(({ file, line, column, found, candidate }) =>
      `${file}:${line}:${column}  ${found} → ${candidate}`,
    );
    return [...rows, m.reviewConfirm(result.approval), ""].join("\n");
  }
  return `${m.reviewApplied(result.applied)}\n${m.summary(result.summary)}\n`;
}
