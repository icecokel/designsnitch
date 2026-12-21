import { isVisibleColor } from "./color.js";

// 예: bg-[#3B82F6], ring-offset-[#fff], text-[rgb(59,130,246)], bg-[oklch(62.3%_0.214_259.815)], bg-[white], bg-[color:#3B82F6]
const ARBITRARY_COLOR =
  /(?<![\w-])([a-z][a-z0-9]*(?:-[a-z0-9]+)*)-\[(?:color:)?(#[0-9a-f]{3,8}|(?:rgba?|hsla?|oklch|hwb|lab|lch|oklab|color)\([^()[\]\s]*\)|[a-z]+)\](?![\w-])/gi;

/**
 * 문자열에서 색을 임의 값으로 쓴 Tailwind 클래스를 찾는다.
 * @param {string} text
 * @returns {{ index: number, text: string, utility: string, value: string }[]}
 */
export function findArbitraryColors(text) {
  return [...text.matchAll(ARBITRARY_COLOR)]
    .filter((match) => isVisibleColor(match[2]))
    .map((match) => ({
      index: match.index,
      text: match[0],
      utility: match[1],
      value: match[2],
    }));
}

/** 예: ("bg", "--color-primary-500") → "bg-primary-500" */
export function tokenToClass(utility, tokenName) {
  return `${utility}-${tokenName.replace(/^--color-/, "")}`;
}

const COLOR_UTILITY =
  "bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|divide|fill|stroke|from|via|to|decoration|accent|caret|shadow|placeholder";
const PALETTE_HUE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
// 예: bg-blue-500, border-t-red-50, text-white
const PALETTE_CLASS = new RegExp(
  `(?<![\\w-])(${COLOR_UTILITY})-((?:${PALETTE_HUE})-(?:50|[1-9]00|950)|black|white)(?![\\w-])`,
  "g",
);

/**
 * 문자열에서 Tailwind 기본 팔레트 색을 쓴 클래스를 찾는다.
 * @param {string} text
 * @returns {{ index: number, text: string, utility: string, name: string }[]}
 */
export function findPaletteClasses(text) {
  return [...text.matchAll(PALETTE_CLASS)].map((match) => ({
    index: match.index,
    text: match[0],
    utility: match[1],
    name: match[2],
  }));
}

// v3 접두어는 variant 다음에 붙는다. 설정과 다른 접두어는 색 유틸리티로 추측하지 않는다.
export function stripV3Prefix(name, prefix = "") {
  return name.startsWith(prefix) ? name.slice(prefix.length) : "";
}

// 토큰 이름만으로도 색 이외의 속성을 바꾸거나 다른 유틸리티와 겹치는 경우다.
const CONFLICTS = [
  /-(?:inherit|current|transparent)$/,
  /^bg-(?:none|auto|cover|contain|fixed|local|scroll|repeat.*|no-repeat|clip-.+|origin-.+|blend-.+|(?:top|bottom|left|right|center)(?:-.+)?|(?:gradient|linear|radial|conic)(?:-.+)?)$/,
  /^text-(?:left|right|center|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|shadow(?:-.+)?|xs|sm|base|lg|(?:\d+)?xl)$/,
  /^(?:border|divide|outline)-(?:solid|dashed|dotted|double|hidden|none|collapse|separate|spacing-.+)$/,
  /^(?:shadow|inset-shadow|drop-shadow|text-shadow)-(?:none|2xs|xs|sm|md|lg|xl|2xl|inner)$/,
  /^(?:ring-inset|fill-none|stroke-none|decoration-(?:solid|double|dotted|dashed|wavy|auto|from-font))$/,
  /^(?:border(?:-[trblxyse])?|ring(?:-offset)?|inset-ring|outline(?:-offset)?|stroke|divide(?:-[xy])?|decoration)-\d+$/,
  // divide-x 는 색이 아니라 구분선의 방향과 굵기다.
  /^divide-[xy](?:-reverse)?$/,
  // Tailwind v3 의 불투명도 유틸리티. 예: bg-opacity-50
  /^(?:bg|text|border|divide|ring|placeholder)-opacity-\d+$/,
  /^bg-(?:size|position)-.+$/,
  /^(?:accent-auto|via-none)$/,
  /^rounded(?:-(?:[trblse]|[tb][lr]|[se][se]))?-(?:none|full)$/,
  /^(?:border|rounded)-(?:[trblxyse]|[tb][lr]|[se][se])$/,
];

export function hasClassConflict(candidates) {
  return candidates.some((candidate) => CONFLICTS.some((re) => re.test(candidate.split("/")[0])));
}

const COLOR_CLASS = new RegExp(`^(?:${COLOR_UTILITY}|inset-ring|inset-shadow|text-shadow|drop-shadow)$`);
export function isColorUtility(utility) {
  return COLOR_CLASS.test(utility);
}
