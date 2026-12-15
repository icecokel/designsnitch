import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { replacementNames } from "./config.js";
import { findArbitraryColors, hasClassConflict, isColorUtility, stripV3Prefix } from "./core/classes.js";
import { colorLabel, findColorValues, isColorProperty } from "./core/color.js";
import { findCssColors } from "./core/css.js";
import { tokenVar } from "./core/tokens.js";
import { createEngine } from "./engine.js";
import { splitPaths } from "./files.js";
import { messages } from "./messages.js";
import { definesTokens, loadTokens } from "./rules/load-tokens.js";
import { matchComponents } from "./rules/use-ds-component.js";
import { isClassContext } from "./rules/visit-strings.js";
import { colorContext } from "./rules/visit-style.js";

const percent = (used, other) => used + other ? Math.round(1000 * used / (used + other)) / 10 : null;

// 클래스 전체를 대조한다. text-sm 같은 크기나 bg-cover 같은 배경 속성은 색으로 세지 않는다.
function colorCounter(tokens) {
  const classes = new Set();
  const variables = new Set();
  for (const names of tokens.colors.values()) {
    for (const name of names) {
      if (!tokens.varOnly.has(name)) classes.add(name.slice("--color-".length));
      if (!tokens.classOnly.has(name)) variables.add(tokenVar(name, tokens).slice(4, -1));
    }
  }
  let used = 0;
  let direct = 0;
  const values = new Set();
  const addDirect = (value) => {
    direct += 1;
    values.add(colorLabel(value));
  };
  function countVariables(text) {
    for (const match of text.matchAll(/\bvar\(\s*(--[\w-]+)\s*(?=[,)])/g)) {
      if (variables.has(match[1])) used += 1;
    }
  }
  function countClasses(text) {
    for (const word of text.split(/\s+/)) {
      if (tokens.prefix && !word.startsWith(tokens.prefix + ":")) continue;
      const utility = word.replace(/^(?:[^\s:[(]+:)+/, "").replace(/^!|!$/g, "");
      const base = stripV3Prefix(utility, tokens.v3Prefix);
      if (!base) continue;
      const [raw] = findArbitraryColors(base);
      if (raw?.index === 0 && isColorUtility(raw.utility)) {
        addDirect(raw.value);
        continue;
      }
      const name = base.split("/")[0];
      if (hasClassConflict([name])) continue;
      for (let index = name.indexOf("-"); index > 0; index = name.indexOf("-", index + 1)) {
        if (!isColorUtility(name.slice(0, index))) continue;
        const suffix = name.slice(index + 1);
        const variable = /^(?:\((?:color:)?(--[\w-]+)\)|\[(?:color:)?var\((--[\w-]+)\)\])$/.exec(suffix);
        if (classes.has(suffix) || (variable && variables.has(variable[1] ?? variable[2]))) {
          used += 1;
          break;
        }
      }
    }
  }
  function countStyle(text, prop) {
    countVariables(text);
    for (const match of findColorValues(text, { named: isColorProperty(prop) })) addDirect(match.value);
  }
  function countCss(css, skipCustomProperties) {
    const root = postcss.parse(css);
    for (const match of findCssColors(css, { skipCustomProperties })) {
      if (!match.utility) addDirect(match.value);
    }
    root.walkAtRules("apply", rule => countClasses(rule.params));
    root.walkDecls(decl => {
      if (skipCustomProperties && decl.prop.startsWith("--")) return;
      countVariables(decl.value.replace(/"[^"]*"|'[^']*'|url\([^)]*\)/g, ""));
    });
  }
  const totals = () => ({ tokens: used, direct, distinct: values.size, percent: percent(used, direct) });
  return { countClasses, countStyle, countCss, totals };
}

export async function collectStats({ cwd, config, paths = ["."], lang }) {
  const tokens = loadTokens({ designsnitch: { ...config, lang } }, cwd);
  const problems = [...tokens.problems];
  const colors = colorCounter(tokens);
  const { components } = config;
  const dsDir = components && path.resolve(cwd, config.root ?? ".", components.path);
  if (dsDir && !fs.existsSync(dsDir)) throw new Error(messages(lang).componentsDirMissing({ dir: dsDir }));
  const sharedNames = new Set(Object.values(components?.replaces ?? {}).flatMap(replacementNames));
  let shared = 0;
  let raw = 0;

  // 설정된 이름과 명시적인 named import 별칭을 기준으로 센다. 구현 폴더 안의 태그는 제외한다.
  const rule = {
    meta: { schema: [] },
    create(context) {
      if (definesTokens(tokens, context.filename)) return {};
      const countTags = dsDir && !context.filename.startsWith(dsDir + path.sep);
      const scan = (node, text) => {
        if (isClassContext(node)) colors.countClasses(text);
        else {
          const slot = colorContext(node, context.sourceCode);
          if (slot?.kind === "style") colors.countStyle(text, slot.property);
        }
      };
      return {
        Literal(node) {
          if (typeof node.value === "string") scan(node, node.value);
        },
        TemplateLiteral(node) {
          for (const quasi of node.quasis) scan(node, quasi.value.raw);
        },
        JSXOpeningElement(node) {
          if (!countTags || node.name.type !== "JSXIdentifier") return;
          const tag = node.name.name;
          if (Object.hasOwn(components.replaces, tag)) {
            if (matchComponents(node, components.replaces[tag]).names.length) raw += 1;
            return;
          }
          let scope = context.sourceCode.getScope(node);
          while (scope && !scope.set.has(tag)) scope = scope.upper;
          const binding = scope?.set.get(tag)?.defs[0]?.node;
          const name = binding?.type === "ImportSpecifier" ? binding.imported.name : tag;
          if (sharedNames.has(name)) shared += 1;
        },
      };
    },
  };
  const engine = createEngine({
    cwd, allowInlineConfig: false,
    config: { plugins: { internal: { rules: { stats: rule } } }, rules: { "internal/stats": "warn" } },
  });
  const { scriptPaths, cssFiles } = splitPaths(cwd, paths);
  const results = scriptPaths.length ? await engine.lintFiles(scriptPaths) : [];
  for (const result of results) {
    for (const message of result.messages) {
      if (message.fatal) problems.push(`${path.relative(cwd, result.filePath)}:${message.line} ${message.message}`);
    }
  }
  for (const file of cssFiles) {
    const target = path.resolve(cwd, file);
    try {
      colors.countCss(fs.readFileSync(target, "utf8"), definesTokens(tokens, target));
    } catch (error) {
      if (error.name !== "CssSyntaxError") throw error;
      problems.push(`${file}:${error.line} ${error.reason}`);
    }
  }
  const duplicates = [];
  for (const [value, group] of tokens.colors) {
    const names = group.filter(name => !tokens.paletteNames.has(name));
    if (names.length > 1) duplicates.push({ value, names });
  }
  return {
    files: results.length + cssFiles.length,
    colors: colors.totals(),
    components: { shared, raw, percent: percent(shared, raw) },
    duplicates, problems,
  };
}

export function formatStats({ colors, components, duplicates, problems }, lang) {
  const m = messages(lang);
  const rate = (used, other, pct) => pct === null ? "—" : `${pct}% (${used}/${used + other})`;
  return [
    ...problems.map(m.notice),
    m.statsColors(rate(colors.tokens, colors.direct, colors.percent)),
    m.statsComponents(rate(components.shared, components.raw, components.percent)),
    m.statsDistinct(colors.distinct),
    m.statsDuplicates(duplicates.length),
    ...duplicates.map(({ value, names }) => `  ${value}  ${names.join(", ")}`),
    "",
  ].join("\n");
}
