import fs from "node:fs";
import path from "node:path";
import { isLang, messages } from "./messages.js";

export const CONFIG_FILE = "designsnitch.config.json";

const EXAMPLE = `{
  "tokens": "./app/globals.css",
  "components": {
    "path": "./components/ui",
    "replaces": { "button": "Button", "input": ["Input", "SearchInput"] }
  }
}`;

/** @typedef {string | { component: string | string[], when?: Record<string, (string | null)[]>, children?: "icon-only" | "other" }} Option */
/** @typedef {Option | Option[]} Replacement */
/** @typedef {string | { file: string, exclude?: string[], prefer?: string[] }} TokenSettings */

/** @param {TokenSettings} tokens */
export function tokenSettings(tokens) {
  return typeof tokens === "string" ? { file: tokens } : tokens;
}

export function invalidTokenField(tokens) {
  if (typeof tokens === "string") return tokens.length > 0 ? null : "tokens";
  if (!isRecord(tokens)) return "tokens";
  if (typeof tokens.file !== "string" || tokens.file.length === 0) return "tokens.file";
  if (tokens.exclude !== undefined && !isPatternList(tokens.exclude, /^[^*]*\*?$/)) return "tokens.exclude";
  if (tokens.prefer !== undefined && !isPatternList(tokens.prefer, /^[^*]+$/)) return "tokens.prefer";
  return null;
}

function isPatternList(values, pattern) {
  return Array.isArray(values) &&
    values.every((value) => typeof value === "string" && value.length > 0 && pattern.test(value));
}

/** @param {Replacement} [replacement] */
export function replacementNames(replacement) {
  const options = Array.isArray(replacement) ? replacement : [replacement];
  return [...new Set(options.flatMap((entry) => typeof entry === "string" ? entry : entry?.component ?? []))];
}

/**
 * 프로젝트의 설정 파일을 읽는다. 문제가 있으면 무엇을 고쳐야 하는지 담은 Error 를 던진다.
 * @param {string} cwd 프로젝트 디렉터리
 * @param {string} [configPath] cwd 기준 설정 파일 경로
 * @param {"en" | "ko"} [lang] 오류 문장의 언어
 * @returns {{ tokens: TokenSettings, root: string, lang?: "en" | "ko", components?: { path: string, replaces: Record<string, Replacement> } }}
 */
export function loadConfig(cwd, configPath = CONFIG_FILE, lang) {
  const m = messages(lang);
  const file = path.resolve(cwd, configPath);

  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error(m.configMissing({ file, example: EXAMPLE }));
  }

  let config;
  try {
    // 편집기에 따라 파일 앞에 BOM 이 붙는다.
    config = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error(m.configUnreadable({ file, reason: error.message }));
  }

  // 오타 난 키를 그냥 넘기면 검사가 약해진 채 통과한다.
  const unknown = (value, allowed, parent = "") => {
    if (!isRecord(value)) return;
    const key = Object.keys(value).find((name) => !allowed.includes(name));
    if (key === undefined) return;
    throw new Error(m.configUnknownKey({ key: parent + key, suggestion: nearestKey(key, allowed), parent, file }));
  };
  unknown(config, ["$schema", "tokens", "components", "lang", "palette"]);
  unknown(config?.tokens, ["file", "exclude", "prefer"], "tokens.");
  unknown(config?.components, ["path", "replaces"], "components.");

  const tokenField = invalidTokenField(config?.tokens);
  if (tokenField === "tokens") throw new Error(m.configNoTokens({ file }));
  if (tokenField) throw new Error(m.invalidTokenSetting({ field: tokenField, file }));
  if (config.lang !== undefined && !isLang(config.lang)) throw new Error(m.configBadLang({ file }));
  if (config.palette !== undefined && config.palette !== "tailwind") throw new Error(m.configBadPalette({ file }));
  if (config.components !== undefined) validateComponents(config.components, file, m);
  return { ...config, root: path.dirname(file) };
}

function validateComponents(components, file, m) {
  if (typeof components?.path !== "string") throw new Error(m.configNoComponentsPath({ file }));
  if (!isRecord(components.replaces)) {
    throw new Error(m.configNoReplaces({ file }));
  }
  for (const [tag, value] of Object.entries(components.replaces)) {
    const options = Array.isArray(value) ? value : [value];
    if (!options.length) throw new Error(m.configBadReplace({ tag, file }));
    for (const [index, option] of options.entries()) {
      const field = Array.isArray(value) ? `${tag}[${index}]` : tag;
      if (typeof option === "string" && option) continue;
      if (!isRecord(option)) throw new Error(m.configBadReplace({ tag: field, file }));
      const extra = Object.keys(option).find((name) => !OPTION_KEYS.includes(name));
      if (extra !== undefined) {
        const parent = `components.replaces.${field}.`;
        throw new Error(m.configUnknownKey({ key: parent + extra, suggestion: nearestKey(extra, OPTION_KEYS), parent, file }));
      }
      const names = Array.isArray(option.component) ? option.component : [option.component];
      if (!names.length || names.some((name) => typeof name !== "string" || !name)) {
        throw new Error(m.configBadReplaceComponent({ tag: field, file }));
      }
      if (option.children !== undefined && !["icon-only", "other"].includes(option.children)) {
        throw new Error(m.configBadChildren({ tag: field, file }));
      }
      if (option.when === undefined) continue;
      if (!isRecord(option.when)) throw new Error(m.configBadWhen({ tag: field, file }));
      for (const [attribute, allowed] of Object.entries(option.when)) {
        if (!Array.isArray(allowed) || allowed.some((entry) => entry !== null && typeof entry !== "string")) {
          throw new Error(m.configBadWhenValues({ tag: field, attribute, file }));
        }
      }
    }
  }
}

const OPTION_KEYS = ["component", "when", "children"];

/** 오타로 보이는 키에 가장 가까운 이름. 두 글자 넘게 다르면 없다. */
function nearestKey(key, allowed) {
  let best = null;
  let bestDistance = 3;
  for (const name of allowed) {
    const distance = editDistance(key.toLowerCase(), name.toLowerCase());
    if (distance < bestDistance) [best, bestDistance] = [name, distance];
  }
  return best;
}

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
