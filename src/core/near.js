import { parseColor } from "./color.js";

// 이 거리 안이면 나란히 놓아야 겨우 구분되는 색이다. OKLab 에서 눈이 겨우 알아차리는 차이가 0.02 쯤이다.
export const NEAR_THRESHOLD = 0.02;
const MAX_NEAR = 3;

/** sRGB hex(#rrggbb) → OKLab. 공식은 CSS Color 4 를 따른다. */
function toOklab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** 두 hex 색이 눈에 얼마나 달라 보이는지. 0 이면 같고, 검정과 흰색이 1 이다. */
export function oklabDistance(a, b) {
  const [x, y] = [toOklab(a.toLowerCase()), toOklab(b.toLowerCase())];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/**
 * 값과 같지는 않지만 가까운 색을 가까운 순서로 고른다. 불투명한 sRGB 색끼리만 비교한다.
 * @param {Map<string, string[]>} colors 색 값 → 토큰 이름들
 * @param {string} value
 * @returns {{ color: string, names: string[], distance: number }[]}
 */
export function nearestColors(colors, value) {
  const color = parseColor(value);
  if (!color?.opaque || !color.key.startsWith("#")) return [];
  return [...colors]
    .filter(([key]) => key.startsWith("#") && key !== color.key)
    .map(([key, names]) => ({ color: key, names, distance: oklabDistance(color.key, key) }))
    .filter((near) => near.distance <= NEAR_THRESHOLD)
    .sort((a, b) => a.distance - b.distance || a.color.localeCompare(b.color))
    .slice(0, MAX_NEAR);
}
