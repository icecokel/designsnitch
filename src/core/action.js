import { hasClassConflict, isColorUtility } from "./classes.js";

/**
 * 직접 쓴 색을 후보로 바꿔도 화면이 같다고 볼 수 있는가.
 * 검사 결과의 action "replace" 와 ESLint 의 자동 수정(--fix)이 같은 판정을 쓴다.
 * 반투명(useTokenAlpha), 테마마다 값이 다른 토큰(useTokenThemed), 스타일이 아닌 자리(useTokenData)는
 * 다른 messageId 로 보고되므로 여기에 들지 않는다. 후보가 여럿이면 사람이 고른다.
 * @param {string | undefined} messageId
 * @param {number} candidateCount
 */
export function isSafeColorReplace(messageId, candidateCount) {
  return messageId === "useToken" && candidateCount === 1;
}

/** CLI(@apply)와 ESLint가 같은 기준으로 색상 자동 수정 여부를 정한다. */
export function colorReason({ utility, classContext = true, candidates, opacity, varOnly, data, themed }) {
  if (utility && (!classContext || !isColorUtility(utility))) return "useTokenContext";
  if (utility && hasClassConflict(candidates)) return "useTokenConflict";
  if (opacity !== null) return "useTokenAlpha";
  if (varOnly) return "useTokenVarOnly";
  if (data) return "useTokenData";
  return themed ? "useTokenThemed" : "useToken";
}
