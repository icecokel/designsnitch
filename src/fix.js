import fs from "node:fs";
import path from "node:path";

/**
 * action 이 replace 인 위반을 후보로 바꿔 쓴다. 다른 action 은 건드리지 않는다.
 * 위치의 글자가 found 와 다르면(그 사이에 파일이 바뀌었으면) 그 건은 건너뛴다.
 * @param {string} cwd
 * @param {import("./check.js").Violation[]} violations
 * @returns {number} 고친 수
 */
export function applyReplacements(cwd, violations) {
  const plan = planReplacements(cwd, violations);
  return writePlan(plan);
}

export function planReplacements(cwd, violations) {
  /** @type {Map<string, import("./check.js").Violation[]>} */
  const byFile = new Map();
  for (const violation of violations) {
    if (violation.action !== "replace" || violation.candidates.length !== 1) continue;
    byFile.set(violation.file, [...(byFile.get(violation.file) ?? []), violation]);
  }

  const plan = [];
  for (const [file, list] of byFile) {
    const target = path.resolve(cwd, file);
    let source = fs.readFileSync(target, "utf8");
    const original = source;
    const lineStarts = [0];
    for (let i = 0; i < source.length; i++) if (source[i] === "\n") lineStarts.push(i + 1);
    const offset = (line, column) => lineStarts[line - 1] + column - 1;

    const edits = list
      .map((v) => ({ start: offset(v.line, v.column), end: offset(v.endLine, v.endColumn), v }))
      .filter(({ start, end, v }) => source.slice(start, end) === v.found)
      // 뒤에서부터 바꿔야 앞의 위치가 밀리지 않는다.
      .sort((a, b) => b.start - a.start);
    let last = Infinity;
    let count = 0;
    for (const { start, end, v } of edits) {
      if (end > last) continue; // 겹치는 범위는 한 번만
      source = source.slice(0, start) + v.candidates[0] + source.slice(end);
      last = start;
      count += 1;
    }
    if (count > 0) plan.push({ target, original, source, count });
  }
  return plan;
}

export function writePlan(plan) {
  let fixed = 0;
  for (const { target, source, count } of plan) {
    fs.writeFileSync(target, source);
    fixed += count;
  }
  return fixed;
}
