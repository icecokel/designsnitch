import { normalizeColor } from "./color.js";
import { nearestColors } from "./near.js";
import { classableTokens, tokenValue } from "./tokens.js";

/**
 * 토큰에 없는 색을 보고 다음에 무엇을 확인하면 되는지 찾는다.
 * - variable: 토큰은 아니지만 같은 값의 CSS 변수가 이미 있다. 그것을 쓰면 화면이 같다.
 * - near: 거의 같은 색의 토큰이 있다. 그것을 쓰면 색이 조금 달라진다.
 * 어느 쪽이든 후보만 보여 주고 사람이 정한다.
 * @param {object} tokens loadTokens 의 결과
 * @param {string} value 색 값
 * @param {string | null} utility 클래스로 쓴 색이면 유틸리티 이름(bg, text ...). 값으로 쓴 색이면 null
 * @returns {null | { messageId: "unknownVariable" | "unknownNear", names: string[], labels: string[], candidates: string[] }}
 *   labels 는 메시지에 적을 이름. near 는 "--color-violet (#8b5cf5)" 처럼 값이 붙는다
 */
export function unknownHint(tokens, value, utility) {
  const key = normalizeColor(value);
  if (!key) return null;

  const variables = tokens.variables?.get(key) ?? [];
  if (variables.length > 0) {
    // Tailwind v3 에는 변수를 가리키는 클래스 표기가 없다.
    const toCandidate = (name) => (utility ? (tokens.tailwindV3 ? null : `${utility}-(${name})`) : `var(${name})`);
    return {
      messageId: "unknownVariable",
      names: variables,
      labels: variables,
      candidates: variables.map(toCandidate).filter((candidate) => candidate !== null),
    };
  }

  const names = [];
  const labels = [];
  const candidates = [];
  for (const near of nearestColors(tokens.colors, value)) {
    const usable = utility
      ? classableTokens(near.names, tokens, utility, null)
      : {
          names: near.names.filter((name) => !tokens.classOnly?.has(name)),
          toClass: (name) => tokenValue(name, tokens.prefix, null),
        };
    for (const name of usable.names) {
      const candidate = usable.toClass(name);
      if (candidate === null) continue;
      names.push(name);
      labels.push(`${name} (${near.color})`);
      candidates.push(candidate);
    }
  }
  return candidates.length > 0 ? { messageId: "unknownNear", names, labels, candidates } : null;
}
