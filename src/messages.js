/**
 * 사람과 에이전트가 읽는 문장을 한곳에 모은다. 영어가 기본이고 한국어를 고를 수 있다.
 * 규칙 이름, JSON 필드 이름, 출력의 구조는 언어와 무관하다.
 */

export const LANGS = ["en", "ko"];

/** @returns {lang is "en" | "ko"} */
export const isLang = (lang) => LANGS.includes(lang);

/**
 * 쓸 언어를 정한다. 앞의 것이 우선한다: 직접 준 값, 환경 변수 DESIGNSNITCH_LANG, 영어.
 * @param {...unknown} candidates 우선순위 순서의 후보. 알 수 없는 값은 건너뛴다
 * @returns {"en" | "ko"}
 */
export function resolveLang(...candidates) {
  return [...candidates, process.env.DESIGNSNITCH_LANG, "en"].find(isLang);
}

/** @param {"en" | "ko"} [lang] */
export function messages(lang) {
  return resolveLang(lang) === "ko" ? ko : en;
}

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// "1 needs", "2 need"
const needs = (n) => (n === 1 ? "needs" : "need");

const en = {
  useTokenConflict: ({ found, candidates }) => `${found} matches ${candidates}, which may also change other properties. Check the generated CSS.`,
  useTokenContext: ({ found, candidates }) => `Check whether ${found} is a Tailwind class before using ${candidates}.`,
  // 규칙
  useToken: ({ found, tokens, candidates }) =>
    `${found} has the same color as ${tokens}. Use instead: ${candidates}`,
  useTokenThemed: ({ found, tokens, candidates }) =>
    `${found} has the same color as ${tokens}. Candidates: ${candidates}. ` +
    "A candidate token has different values across themes. Using it can change the color in another theme.",
  useTokenAlpha: ({ found, tokens, opacity, candidates }) =>
    `${found} is ${tokens} at ${opacity}% opacity. Use instead: ${candidates}`,
  useTokenData: ({ found, tokens, candidates }) =>
    `${found} has the same color as ${tokens}. It is not in a style, so check that var() works where this value is used. Candidate: ${candidates}`,
  useTokenClassOnly: ({ found, tokens }) =>
    `${found} has the same color as ${tokens}, but Tailwind makes no CSS variable for that token, so there is no var() to use here.`,
  useTokenVarOnly: ({ found, tokens, candidates }) =>
    candidates
      ? `${found} has the same color as ${tokens}, but that token is declared outside @theme, so Tailwind makes no class for it. Candidate: ${candidates}. Declaring it in @theme gives it a class.`
      : `${found} has the same color as ${tokens}, but that token is only a CSS variable. Tailwind v3 makes classes from tailwind.config, so there is no class for it. Adding it to the config gives it a class.`,
  sizeUseToken: ({ kind, reason, found, tokens, candidates }) => {
    const what = kind === "radius" ? "radius" : "font size";
    if (reason === "useTokenThemed") return `${found} matches ${tokens} but the size can change across themes. Check ${candidates}.`;
    if (reason === "useTokenConflict" || reason === "useTokenContext") return en[reason]({ found, candidates });
    if (reason === "useTokenUnit")
      return `${found} is the same ${what} as ${tokens} only when the root font size is 16px, because one is in px and the other in rem. Candidate: ${candidates}`;
    if (reason === "useTokenVarOnly")
      return `${found} has the same ${what} as ${tokens}, but that token is declared outside @theme, so Tailwind makes no class for it. Candidate: ${candidates}. Declaring it in @theme gives it a class.`;
    if (reason === "useTokenLineHeight")
      return `${found} has the same font size as ${tokens}, but a font size class can also set the line height, so the text may move. Candidate: ${candidates}`;
    return `${found} has the same ${what} as ${tokens}. Use instead: ${candidates}`;
  },
  radiusUnknown: ({ found }) => `The radius ${found} is not in the tokens.`,
  fontSizeUnknown: ({ found }) => `The font size ${found} is not in the tokens.`,
  unknownColor: ({ found }) => `The color of ${found} is not in the tokens.`,
  unknownCssColor: ({ value }) => `The color ${value} is not in the tokens.`,
  unknownNear: ({ found, raw, names, candidates }) =>
    `The color ${raw ? "" : "of "}${found} is not in the tokens. The closest ${names.length === 1 ? "token is" : "tokens are"} ${names.join(", ")}. Candidate: ${candidates}. Using it changes the color.`,
  unknownVariable: ({ found, raw, names, candidates }) =>
    `The color ${raw ? "" : "of "}${found} is not in the tokens, but the CSS variable ${names.join(", ")} has the same value.${candidates ? ` Candidate: ${candidates}` : ""}`,
  useComponent: ({ tag, component, path }) =>
    `Use a design system component instead of <${tag}>: ${component} (${path})`,
  useComponentAsk: ({ tag, component, path, dynamicAttribute }) => {
    const reason = dynamicAttribute === undefined
      ? "The element has spread attributes."
      : `The "${dynamicAttribute}" attribute has a dynamic value.`;
    return `Check whether <${tag}> can be replaced with ${component} (${path}). ${reason}`;
  },
  replaceWith: ({ className }) => `Replace with ${className}`,

  // 실행하지 못했을 때
  nodeVersionUnsupported: ({ minimum, version }) =>
    `Node.js ${minimum} or later is required (current version: ${version}).`,
  tokensSettingMissing: () =>
    "designsnitch: set settings.designsnitch.tokens to the path of the token CSS file.",
  invalidTokenSetting: ({ field, file }) => {
    const details = {
      "tokens.file": "a non-empty token CSS file path",
      "tokens.exclude": "an array of non-empty token names or patterns with a trailing *",
      "tokens.prefer": "an array of non-empty token name prefixes without wildcards",
    };
    return `"${field}" must be ${details[field]}.${file ? ` (${file})` : ""}`;
  },
  tokensFileMissing: ({ file }) => `designsnitch: token CSS file not found: ${file}`,
  tokensUnreadable: ({ file, line, column, reason }) =>
    `designsnitch: could not read the token CSS: ${file}:${line}:${column} ${reason}`,
  componentsDirMissing: ({ dir }) => `Design system component directory not found: ${dir}`,
  configMissing: ({ file, example }) =>
    `Config file not found: ${file}\n` +
    `Create it with content like this. The designsnitch-setup skill can write it by reading the repository.\n${example}`,
  configUnreadable: ({ file, reason }) => `Could not read the config file: ${file}\n${reason}`,
  configNoTokens: ({ file }) =>
    `The config file has no "tokens" (the path of the token CSS file): ${file}`,
  configNoComponentsPath: ({ file }) =>
    `The config file has no "components.path" (the design system component directory): ${file}`,
  configNoReplaces: ({ file }) =>
    `The config file has no "components.replaces" (raw tags and the components that replace them): ${file}`,
  configBadReplace: ({ tag, file }) =>
    `"components.replaces.${tag}" in the config file must be a component name, an array of names, or an object with a "component" field: ${file}`,
  configBadReplaceComponent: ({ tag, file }) =>
    `"components.replaces.${tag}.component" in the config file must be a component name or a non-empty array of names: ${file}`,
  configBadChildren: ({ tag, file }) => `"components.replaces.${tag}.children" must be "icon-only" or "other". (${file})`,
  configBadWhen: ({ tag, file }) =>
    `"components.replaces.${tag}.when" in the config file must be an object mapping attributes to allowed values: ${file}`,
  configBadWhenValues: ({ tag, attribute, file }) =>
    `"components.replaces.${tag}.when.${attribute}" in the config file must be an array of strings or null values: ${file}`,
  configBadLang: ({ file }) => `"lang" in the config file must be "en" or "ko": ${file}`,
  configBadPalette: ({ file }) => `"palette" in the config file must be "tailwind": ${file}`,
  configUnknownKey: ({ key, suggestion, parent, file }) =>
    `Unknown key "${key}" in the config file${suggestion ? `. Did you mean "${parent}${suggestion}"?` : "."} Unknown keys are not ignored, because a misspelled one would quietly turn a check off: ${file}`,
  pathMissing: ({ path }) => `Nothing to check at ${path}: no such file or directory.`,
  pathUnsupported: ({ path }) => `${path} is not a file designsnitch checks. It reads .js, .jsx, .ts, .tsx (and .mjs, .cjs, .mts, .cts) and .css files.`,
  settingsBadHooks: ({ file, event }) => `"hooks.${event}" in ${file} must be a list. Fix it and run again. Nothing was changed.`,
  tailwindConfigFailed: ({ file, reason }) =>
    `Could not load the Tailwind config ${file}: ${reason}. Colors defined there are not known, so they are reported as "not in the tokens".`,
  paletteMissing: ({ root }) =>
    `The config sets "palette": "tailwind", but tailwindcss could not be found from ${root}. Install the project's dependencies, or remove "palette".`,
  settingsUnreadable: ({ file }) => `Could not read ${file}. Fix the JSON and run again.`,

  // check
  noColorTokens: ({ tokens }) =>
    `No color token could be read from ${tokens}. ` +
    "A --color-* variable is read when its value is a hex, rgb(), hsl() or oklch() color, or a var() that leads to one. " +
    'Until then every color written by hand is reported as "not in the tokens".',
  nextNoTokens: () =>
    "There are no color tokens, so there is nothing to judge colors against. Before fixing any color, collect the colors in use with `designsnitch colors` and decide the tokens.",
  nextRepair: (n) => `action "repair" (${n}): fix the syntax error in that file first.`,
  nextReplace: (n) =>
    `action "replace" (${n}): run npx designsnitch check --fix, which replaces found with the candidate. Add paths to fix only those files.`,
  fixed: (n) =>
    n === 0
      ? "Nothing to fix: no violation can be replaced with the screen staying the same."
      : `Fixed ${count(n, "place")} where the token gives the same screen.`,
  nextMigrate: (n) =>
    `action "migrate" (${n}): replace the tag with the component in candidates. Read that component first: add the import, pass on the props it accepts, and drop className values it already applies. If it cannot do what the tag did or would change how it looks, do not change the component to make it fit: leave the tag and ask the user.`,
  nextAsk: (n) =>
    `Before making changes, ask the user about the ${count(n, "entry", "entries")} in decisions. Include how often each comes up, the candidates, and the reasons for asking.`,
  hookNextAsk: (n) =>
    `action "ask" (${n}): do not change these. Ask the user, and include how often and for what each color is used, which \`designsnitch colors\` shows.`,
  nextRerun: () => "After fixing, run the same command again.",
  nextNone: () => "No violations.",

  // 사람용 출력
  designSystem: ({ colorTokens, paletteColors = 0, components }) =>
    `Design system: ${count(colorTokens, "color token")}` +
    (paletteColors > 0 ? ` and the Tailwind palette (${count(paletteColors, "color")})` : "") +
    ", " +
    (components > 0 ? count(components, "component") : "no components configured"),
  notice: (problem) => `Note: ${problem}`,
  severity: { error: "error", warning: "warning" },
  summary: ({ errors, warnings, files }) =>
    `${count(errors, "error")}, ${count(warnings, "warning")} (${count(files, "file")} checked)`,
  actions: ({ replace, migrate = 0, ask, repair, decisions }) =>
    [
      `${replace} can be replaced right away`,
      ...(migrate > 0 ? [`${migrate} to move to a component`] : []),
      `${ask} ${needs(ask)} a person's decision (${count(decisions, "decision")})`,
      ...(repair > 0 ? [`${repair} ${needs(repair)} a syntax fix`] : []),
    ].join(", "),
  noViolations: ({ files }) => `No violations. (${count(files, "file")} checked)`,
  unchecked: ({ colors, files }) =>
    `Not checked: ${count(colors, "color")} in other strings in ${count(files, "file")}, such as theme objects and chart options. \`designsnitch colors\` lists them.`,

  // colors
  sizesNone: ({ files }) => `No hand-written font sizes, radii or spacing found in the code. (${count(files, "file")} checked)`,
  sizesSummary: ({ fontSizes, radii, spacing, uses, files }) =>
    `Sizes written by hand: ${count(fontSizes, "font size")}, ${count(radii, "radius", "radii")}, ${count(spacing, "spacing value")} (${count(uses, "use")}, ${count(files, "file")} checked)`,
  fontSizesTitle: "Font sizes",
  radiiTitle: "Radii",
  spacingTitle: "Spacing (collected only, not checked)",
  sizeInClass: (n) => `class ${n}`,
  sizeInStyle: (n) => `style ${n}`,
  colorsNone: ({ files }) => `No colors found in the code. (${count(files, "file")} checked)`,
  colorsSummary: ({ colors, paletteColors, uses, files }) =>
    `Colors used in the code: ${colors} hex, ${paletteColors} from the default palette (${count(uses, "use")}, ${count(files, "file")} checked)`,
  hexTitle: "Hex colors",
  paletteTitle: "Tailwind default palette",
  usage: ({ uses, files }) => `${count(uses, "use")}  ${count(files, "file")}`,
  literals: (n) => `string ${n}`,
  css: (n) => `CSS ${n}`,
  tokenNote: (tokens) => (tokens.length > 0 ? `token: ${tokens.join(", ")}` : "no token"),

  // hook
  hookHeader: (n) => `designsnitch: ${count(n, "design system error")} in the files you just changed.`,
  nextTitle: "What to do next",

  // install
  skillsCopied: ({ n, dir }) => `Copied ${count(n, "skill")} to ${dir}.`,
  hookRegistered: ({ file }) => `Registered the hook in ${file}.`,
  hookAlready: ({ file }) => `The hook is already registered in ${file}.`,
  commandsAllowed: ({ file }) =>
    `Allowed the check commands (npx designsnitch check, colors, sizes) in ${file}, so the agent can run them without asking.`,
  codexTrust: () =>
    "Codex runs project hooks only in a trusted project, and only hooks you have approved. Open Codex in this project and approve the project and the hook when it asks.",
  geminiTrust: () =>
    "Gemini CLI warns before it runs a new project hook. Open Gemini CLI in this project and allow the hook. If you have turned on folder trust, trust this folder too.",
  grokTrust: () =>
    "Grok Build runs project hooks only in a trusted project. Open Grok Build in this project and trust it with /hooks-trust, or start it with --trust.",
  installPackage: () =>
    "Install the package in the project so the hook runs quickly every time: npm install --save-dev designsnitch",
  askAgent: ({ configFile }) =>
    `Ask your coding agent: "Set up designsnitch in this project." It finds the token CSS and the shared components, writes ${configFile}, and puts the rules into ESLint.`,

  statsColors: rate => `Color token usage  ${rate}`,
  statsComponents: rate => `Shared component usage  ${rate}`,
  statsDistinct: n => `Distinct colors written directly  ${n}`,
  statsDuplicates: n => `Values shared by multiple project tokens  ${n}`,
  reviewBlocked: "Resolve config and parse problems before reviewing changes.",
  reviewEmpty: "No decisions eligible for batch replacement.",
  reviewHelp: "Preview with --select decision-N=candidate. Repeat --select for more groups.",
  reviewRecommended: name => ` (recommended ${name})`,
  reviewConfirm: hash => `Preview only. To approve these changes, repeat the command with --apply ${hash}`,
  reviewApplied: n => `Applied ${n} approved replacements.`,
  reviewStale: "The selection or files have changed. Preview again before applying.",
  badChoice: value => `Invalid or repeated selection ${value}. Run review to see eligible candidates.`,
  cliUsage: `Usage: designsnitch <command> [paths...] [--format text|json] [--fix] [--config file] [--lang en|ko]

Commands
  stats     Show token and component usage and tokens sharing a value.
  review    Preview --select decision-N=candidate and confirm with --apply <hash>.
  check     Checks that UI code follows the design system.
  colors    Lists the colors the code uses. Works without a config file.
  sizes     Lists the font sizes, radii and spacing the code writes by hand. Works without a config file.
  hook      Called from a coding agent's hook. Exits with 2 when a file just changed has errors.
  install   Installs the skills and the agent hook into the project.

Options
  paths       Files or directories to look at (default: the current directory)
  --format    Output format: text (default) or json
  --fix       For check, replace what can be replaced with the screen staying the same (action "replace")
  --config    Path of the config file (default: designsnitch.config.json)
  --lang      Language of the messages: en (default) or ko
  --agent     For install, the agent to install for: --agent claude|codex|gemini|grok|all (default: claude)
  --version   Print the version

Exit codes of check: 0 no errors, 1 errors found, 2 could not run
`,
};

const ko = {
  useTokenConflict: ({ found, candidates }) => `${found}의 후보 ${candidates}가 다른 속성까지 바꿀 수 있습니다. 빌드한 CSS를 확인하세요.`,
  useTokenContext: ({ found, candidates }) => `${found}가 Tailwind 클래스인지 확인한 뒤 ${candidates} 사용을 결정하세요.`,
  useToken: ({ found, tokens, candidates }) =>
    `${found}의 색은 토큰 ${tokens}의 값입니다. 대신 사용: ${candidates}`,
  useTokenThemed: ({ found, tokens, candidates }) =>
    `${found}의 색은 토큰 ${tokens}의 값입니다. 후보: ${candidates}. ` +
    "후보 중 테마마다 값이 다른 토큰이 있어 그 토큰으로 바꾸면 다른 테마에서 색이 바뀔 수 있습니다.",
  useTokenAlpha: ({ found, tokens, opacity, candidates }) =>
    `${found}의 색은 토큰 ${tokens}에 불투명도 ${opacity}%를 준 값입니다. 대신 사용: ${candidates}`,
  useTokenData: ({ found, tokens, candidates }) =>
    `${found}의 색은 토큰 ${tokens}의 값입니다. 스타일이 아닌 자리라서, 이 값을 쓰는 곳에서 var()가 통하는지 확인해야 합니다. 후보: ${candidates}`,
  useTokenClassOnly: ({ found, tokens }) =>
    `${found}의 색은 토큰 ${tokens}의 값이지만, Tailwind가 이 토큰의 CSS 변수를 만들지 않아서 여기에 쓸 var()가 없습니다.`,
  useTokenVarOnly: ({ found, tokens, candidates }) =>
    candidates
      ? `${found}의 색은 토큰 ${tokens}의 값이지만, 이 토큰은 @theme 밖에 선언되어 Tailwind가 클래스를 만들지 않습니다. 후보: ${candidates}. @theme에 선언하면 클래스가 생깁니다.`
      : `${found}의 색은 토큰 ${tokens}의 값이지만, 이 토큰은 CSS 변수로만 있습니다. Tailwind v3는 tailwind.config에서 클래스를 만들므로 이 토큰의 클래스가 없습니다. 설정에 추가하면 클래스가 생깁니다.`,
  sizeUseToken: ({ kind, reason, found, tokens, candidates }) => {
    const what = kind === "radius" ? "radius" : "글자 크기";
    if (reason === "useTokenThemed") return `${found}와 ${tokens}의 크기가 다른 테마에서는 다를 수 있습니다. 후보 ${candidates}를 확인하세요.`;
    if (reason === "useTokenConflict" || reason === "useTokenContext") return ko[reason]({ found, candidates });
    if (reason === "useTokenUnit")
      return `${found}은(는) 루트 글자 크기가 16px일 때만 토큰 ${tokens}와 같은 ${what}입니다. 한쪽은 px, 다른 쪽은 rem이기 때문입니다. 후보: ${candidates}`;
    if (reason === "useTokenVarOnly")
      return `${found}의 ${what}는 토큰 ${tokens}의 값이지만, 이 토큰은 @theme 밖에 선언되어 Tailwind가 클래스를 만들지 않습니다. 후보: ${candidates}. @theme에 선언하면 클래스가 생깁니다.`;
    if (reason === "useTokenLineHeight")
      return `${found}의 글자 크기는 토큰 ${tokens}의 값입니다. 다만 글자 크기 클래스는 줄 높이도 함께 정할 수 있어 글의 위치가 달라질 수 있습니다. 후보: ${candidates}`;
    return `${found}의 ${what}는 토큰 ${tokens}의 값입니다. 대신 사용: ${candidates}`;
  },
  radiusUnknown: ({ found }) => `${found}의 radius는 토큰에 없습니다.`,
  fontSizeUnknown: ({ found }) => `${found}의 글자 크기는 토큰에 없습니다.`,
  unknownColor: ({ found }) => `${found}의 색은 토큰에 없습니다.`,
  unknownCssColor: ({ value }) => `${value}의 색은 토큰에 없습니다.`,
  unknownNear: ({ found, names, candidates }) =>
    `${found}의 색은 토큰에 없습니다. 가장 가까운 토큰은 ${names.join(", ")}입니다. 후보: ${candidates}. 바꾸면 색이 달라집니다.`,
  unknownVariable: ({ found, names, candidates }) =>
    `${found}의 색은 토큰에 없지만, 같은 값의 CSS 변수 ${names.join(", ")}가 있습니다.${candidates ? ` 후보: ${candidates}` : ""}`,
  useComponent: ({ tag, component, path }) =>
    `<${tag}> 대신 디자인 시스템 컴포넌트를 사용하세요: ${component} (${path})`,
  useComponentAsk: ({ tag, component, path, dynamicAttribute }) => {
    const reason = dynamicAttribute === undefined
      ? "요소에 spread 속성이 있습니다."
      : `"${dynamicAttribute}" 속성 값이 동적입니다.`;
    return `<${tag}>를 ${component} (${path})로 바꿀 수 있는지 확인하세요. ${reason}`;
  },
  replaceWith: ({ className }) => `${className}(으)로 바꾸기`,

  nodeVersionUnsupported: ({ minimum, version }) =>
    `Node.js ${minimum} 이상이 필요합니다(현재 버전: ${version}).`,
  tokensSettingMissing: () =>
    "designsnitch: settings.designsnitch.tokens 에 토큰 CSS 파일 경로를 설정하세요.",
  invalidTokenSetting: ({ field, file }) => {
    const details = {
      "tokens.file": "비어 있지 않은 토큰 CSS 파일 경로를 입력하세요",
      "tokens.exclude": "비어 있지 않은 토큰 이름이나 끝에 *가 있는 패턴을 배열로 입력하세요",
      "tokens.prefer": "와일드카드가 없는 토큰 이름 접두어를 배열로 입력하세요",
    };
    return `"${field}"에 ${details[field]}.${file ? ` (${file})` : ""}`;
  },
  tokensFileMissing: ({ file }) => `designsnitch: 토큰 CSS 파일을 찾을 수 없습니다: ${file}`,
  tokensUnreadable: ({ file, line, column, reason }) =>
    `designsnitch: 토큰 CSS를 읽을 수 없습니다: ${file}:${line}:${column} ${reason}`,
  componentsDirMissing: ({ dir }) => `디자인 시스템 컴포넌트 경로를 찾을 수 없습니다: ${dir}`,
  configMissing: ({ file, example }) =>
    `설정 파일이 없습니다: ${file}\n` +
    `다음과 같은 내용으로 만드세요. designsnitch-setup 스킬을 따르면 저장소를 읽어서 만들 수 있습니다.\n${example}`,
  configUnreadable: ({ file, reason }) => `설정 파일을 읽을 수 없습니다: ${file}\n${reason}`,
  configNoTokens: ({ file }) => `설정 파일에 "tokens"(토큰 CSS 파일 경로)가 없습니다: ${file}`,
  configNoComponentsPath: ({ file }) =>
    `설정 파일의 "components.path"(디자인 시스템 컴포넌트 경로)가 없습니다: ${file}`,
  configNoReplaces: ({ file }) =>
    `설정 파일의 "components.replaces"(raw 태그와 대체 컴포넌트)가 없습니다: ${file}`,
  configBadReplace: ({ tag, file }) =>
    `설정 파일의 "components.replaces.${tag}"는 컴포넌트 이름, 이름의 배열 또는 "component" 필드가 있는 객체여야 합니다: ${file}`,
  configBadReplaceComponent: ({ tag, file }) =>
    `설정 파일의 "components.replaces.${tag}.component"는 컴포넌트 이름 또는 이름이 하나 이상 담긴 배열이어야 합니다: ${file}`,
  configBadChildren: ({ tag, file }) => `"components.replaces.${tag}.children" 값은 "icon-only" 또는 "other"여야 합니다. (${file})`,
  configBadWhen: ({ tag, file }) =>
    `설정 파일의 "components.replaces.${tag}.when"은 속성별 허용 값을 지정하는 객체여야 합니다: ${file}`,
  configBadWhenValues: ({ tag, attribute, file }) =>
    `설정 파일의 "components.replaces.${tag}.when.${attribute}"는 문자열 또는 null을 담은 배열이어야 합니다: ${file}`,
  configBadLang: ({ file }) => `설정 파일의 "lang"은 "en"이나 "ko"여야 합니다: ${file}`,
  configBadPalette: ({ file }) => `설정 파일의 "palette"는 "tailwind"여야 합니다: ${file}`,
  configUnknownKey: ({ key, suggestion, parent, file }) =>
    `설정 파일에 알 수 없는 키 "${key}"가 있습니다.${suggestion ? ` "${parent}${suggestion}"를 쓰려던 것인가요?` : ""} 오타 난 키를 넘기면 검사가 조용히 꺼지므로 무시하지 않습니다: ${file}`,
  pathMissing: ({ path }) => `검사할 것이 없습니다. ${path} 은(는) 없는 파일이나 디렉터리입니다.`,
  pathUnsupported: ({ path }) => `${path} 은(는) designsnitch가 검사하는 파일이 아닙니다. .js, .jsx, .ts, .tsx(.mjs, .cjs, .mts, .cts 포함)와 .css 파일을 읽습니다.`,
  settingsBadHooks: ({ file, event }) => `${file} 의 "hooks.${event}"는 배열이어야 합니다. 고친 뒤 다시 실행하세요. 아무것도 바꾸지 않았습니다.`,
  tailwindConfigFailed: ({ file, reason }) =>
    `Tailwind 설정을 불러오지 못했습니다: ${file}: ${reason}. 거기에 정의된 색을 알 수 없어서 "토큰에 없음"으로 나옵니다.`,
  paletteMissing: ({ root }) =>
    `설정에 "palette": "tailwind"가 있지만 ${root}에서 tailwindcss를 찾지 못했습니다. 프로젝트의 의존성을 설치하거나 "palette"를 지우세요.`,
  settingsUnreadable: ({ file }) => `${file} 을 읽을 수 없습니다. JSON 형식을 고친 뒤 다시 실행하세요.`,

  noColorTokens: ({ tokens }) =>
    `색 토큰을 하나도 읽지 못했습니다: ${tokens}. ` +
    "--color-* 변수의 값이 hex, rgb(), hsl(), oklch() 색이거나, var()로 그런 값을 가리켜야 읽을 수 있습니다. " +
    '지금은 직접 쓴 색이 모두 "토큰에 없음" 경고로 나옵니다.',
  nextNoTokens: () =>
    "색 토큰이 없어서 색을 판정할 기준이 없습니다. 색을 고치기 전에 `designsnitch colors`로 쓰이는 색을 모아 토큰부터 정하세요.",
  nextRepair: (n) => `action이 repair인 ${n}건은 그 파일의 문법 오류부터 고치세요.`,
  nextReplace: (n) =>
    `action이 replace인 ${n}건은 npx designsnitch check --fix 로 고치세요. found를 후보로 바꿉니다. 경로를 주면 그 파일만 고칩니다.`,
  fixed: (n) => (n === 0 ? "고칠 것이 없습니다. 바꿔도 화면이 같은 위반이 없습니다." : `바꿔도 화면이 같은 ${n}곳을 토큰으로 고쳤습니다.`),
  nextMigrate: (n) =>
    `action이 migrate인 ${n}건은 태그를 candidates의 컴포넌트로 바꾸세요. 먼저 그 컴포넌트를 읽고, import를 더하고, 컴포넌트가 받는 props를 넘기고, 컴포넌트가 이미 주는 className은 지우세요. 태그가 하던 일을 컴포넌트가 못 하거나 모양이 달라지면, 컴포넌트를 고쳐서 맞추지 말고 태그를 그대로 둔 채 사용자에게 물으세요.`,
  nextAsk: (n) =>
    `변경하기 전에 decisions의 ${n}건을 사용자에게 물으세요. 사용 횟수와 후보, 확인이 필요한 이유를 함께 알려 주세요.`,
  hookNextAsk: (n) =>
    `action이 ask인 ${n}건은 바꾸지 말고 사용자에게 물으세요. 물을 때는 \`designsnitch colors\`로 그 색이 몇 곳에서 어떻게 쓰이는지 확인해서 근거로 함께 주세요.`,
  nextRerun: () => "고친 뒤 같은 명령을 다시 실행하세요.",
  nextNone: () => "위반이 없습니다.",

  designSystem: ({ colorTokens, paletteColors = 0, components }) =>
    `디자인 시스템: 색 토큰 ${colorTokens}개` +
    (paletteColors > 0 ? `와 Tailwind 기본 팔레트(색 ${paletteColors}개)` : "") +
    ", " +
    (components > 0 ? `컴포넌트 ${components}개` : "컴포넌트 설정 없음"),
  notice: (problem) => `주의: ${problem}`,
  severity: { error: "오류", warning: "경고" },
  summary: ({ errors, warnings, files }) =>
    `오류 ${errors}개, 경고 ${warnings}개 (파일 ${files}개 검사)`,
  actions: ({ replace, migrate = 0, ask, repair, decisions }) =>
    [
      `바로 바꿀 수 있는 것 ${replace}건`,
      ...(migrate > 0 ? [`컴포넌트로 옮길 것 ${migrate}건`] : []),
      `사람이 정해야 하는 것 ${ask}건 (결정 ${decisions}개)`,
      ...(repair > 0 ? [`문법을 고쳐야 하는 것 ${repair}건`] : []),
    ].join(", "),
  noViolations: ({ files }) => `위반이 없습니다. (파일 ${files}개 검사)`,
  unchecked: ({ colors, files }) =>
    `검사하지 못함: 테마 객체나 차트 옵션 같은 다른 문자열에 색 ${colors}개 (파일 ${files}개). \`designsnitch colors\`로 볼 수 있습니다.`,

  sizesNone: ({ files }) => `코드에서 직접 쓴 글자 크기, radius, 간격을 찾지 못했습니다. (파일 ${files}개 검사)`,
  sizesSummary: ({ fontSizes, radii, spacing, uses, files }) =>
    `직접 쓴 크기: 글자 크기 ${fontSizes}종, radius ${radii}종, 간격 ${spacing}종 (사용 ${uses}곳, 파일 ${files}개 검사)`,
  fontSizesTitle: "글자 크기",
  radiiTitle: "radius",
  spacingTitle: "간격 (모으기만 하고 검사하지 않음)",
  sizeInClass: (n) => `클래스 ${n}`,
  sizeInStyle: (n) => `스타일 ${n}`,
  colorsNone: ({ files }) => `코드에서 색을 찾지 못했습니다. (파일 ${files}개 검사)`,
  colorsSummary: ({ colors, paletteColors, uses, files }) =>
    `코드에서 쓰는 색: hex ${colors}개, 기본 팔레트 ${paletteColors}개 (사용 ${uses}곳, 파일 ${files}개 검사)`,
  hexTitle: "hex 색",
  paletteTitle: "Tailwind 기본 팔레트",
  usage: ({ uses, files }) => `${uses}곳  파일 ${files}개`,
  literals: (n) => `문자열 ${n}`,
  css: (n) => `CSS ${n}`,
  tokenNote: (tokens) => (tokens.length > 0 ? `토큰: ${tokens.join(", ")}` : "토큰 없음"),

  hookHeader: (n) => `designsnitch: 방금 고친 파일에 디자인 시스템 오류가 ${n}건 있습니다.`,
  nextTitle: "다음에 할 일",

  skillsCopied: ({ n, dir }) => `스킬 ${n}개를 ${dir} 에 복사했습니다.`,
  hookRegistered: ({ file }) => `훅을 ${file} 에 등록했습니다.`,
  hookAlready: ({ file }) => `훅은 이미 ${file} 에 등록되어 있습니다.`,
  commandsAllowed: ({ file }) => `검사 명령(npx designsnitch check, colors, sizes)을 ${file} 의 허용 목록에 넣었습니다.`,
  codexTrust: () =>
    "Codex는 신뢰한 프로젝트에서, 사용자가 승인한 훅만 실행합니다. 이 프로젝트에서 Codex를 열고 프로젝트 신뢰와 훅 승인을 요청받으면 승인하세요.",
  geminiTrust: () =>
    "Gemini CLI는 프로젝트에 새 훅이 생기면 실행하기 전에 경고합니다. 이 프로젝트에서 Gemini CLI를 열고 훅을 허용하세요. 폴더 신뢰 기능을 켜 두었다면 이 폴더도 신뢰해야 합니다.",
  grokTrust: () =>
    "Grok Build는 신뢰한 프로젝트의 훅만 실행합니다. 이 프로젝트에서 Grok Build를 열고 /hooks-trust 로 신뢰하거나 --trust 로 시작하세요.",
  installPackage: () =>
    "훅이 매번 빠르게 돌도록 프로젝트에 설치하세요: npm install --save-dev designsnitch",
  askAgent: ({ configFile }) =>
    `코딩 에이전트에게 "이 프로젝트에 designsnitch를 설정해 줘"라고 요청하세요. 토큰 CSS와 공용 컴포넌트를 찾아 ${configFile} 을 만들고 ESLint에 규칙을 넣습니다.`,

  statsColors: rate => `색상 토큰 사용률  ${rate}`,
  statsComponents: rate => `공용 컴포넌트 사용률  ${rate}`,
  statsDistinct: n => `직접 쓴 색상  ${n}종`,
  statsDuplicates: n => `값이 같은 프로젝트 토큰  ${n}그룹`,
  reviewBlocked: "설정과 구문 오류를 먼저 해결한 뒤 다시 검토하세요.",
  reviewEmpty: "일괄 적용할 수 있는 결정이 없습니다.",
  reviewHelp: "--select 결정ID=후보 로 미리 보세요. 여러 그룹은 --select 를 반복하세요.",
  reviewRecommended: name => ` (추천 ${name})`,
  reviewConfirm: hash => `미리 보기입니다. 승인하려면 같은 명령에 --apply ${hash} 를 추가하세요.`,
  reviewApplied: n => `승인한 ${n}곳을 바꿨습니다.`,
  reviewStale: "선택이나 파일이 달라졌습니다. 다시 미리 보고 적용하세요.",
  badChoice: value => `잘못됐거나 중복된 선택입니다 (${value}). review 로 가능한 후보를 확인하세요.`,
  cliUsage: `사용법: designsnitch <명령> [경로...] [--format text|json] [--fix] [--config 파일] [--lang en|ko]

명령
  stats     토큰과 공용 컴포넌트 사용률, 값이 같은 토큰을 보여 줍니다.
  review    --select 결정ID=후보 로 미리 본 뒤 --apply <해시> 로 승인한 곳만 바꿉니다.
  check     UI 코드가 디자인 시스템을 따르는지 검사합니다.
  colors    코드에서 쓰는 색을 모아 보여줍니다. 설정 파일이 없어도 됩니다.
  sizes     코드가 직접 쓴 글자 크기, radius, 간격을 모아 보여줍니다. 설정 파일이 없어도 됩니다.
  hook      코딩 에이전트의 훅에서 부릅니다. 방금 고친 파일에 오류가 있으면 2로 끝납니다.
  install   스킬과 에이전트 훅을 프로젝트에 설치합니다.

옵션
  경로        볼 파일이나 디렉터리 (기본: 현재 디렉터리)
  --format    출력 형식. text(기본) 또는 json
  --fix       check 에서, 바꿔도 화면이 같은 것(action 이 replace)을 고칩니다
  --config    설정 파일 경로 (기본: designsnitch.config.json)
  --lang      메시지의 언어. en(기본) 또는 ko
  --agent     install 에서 설치할 에이전트. --agent claude|codex|gemini|grok|all (기본: claude)
  --version   버전을 출력합니다

check 의 종료 코드: 0 오류 없음, 1 오류 있음, 2 실행하지 못함
`,
};
