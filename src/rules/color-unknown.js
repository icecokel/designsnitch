import { findArbitraryColors } from "../core/classes.js";
import { unknownHint } from "../core/hints.js";
import { lookupColor } from "../core/tokens.js";
import { definesTokens, loadTokens } from "./load-tokens.js";
import { ruleSettings } from "./settings.js";
import { ruleMessages, suggestClasses, TEXT } from "./suggest.js";
import { visitStrings } from "./visit-strings.js";
import { mergeVisitors, visitInlineStyleColors } from "./visit-style.js";

/** @type {import("eslint").Rule.RuleModule} */
export default {
  meta: {
    type: "suggestion",
    docs: { description: "Report hex colors that have no matching token" },
    schema: [],
    hasSuggestions: true,
    messages: { unknown: TEXT, unknownNear: TEXT, unknownVariable: TEXT, replace: TEXT },
  },
  create(context) {
    let tokens;
    try {
      tokens = loadTokens(ruleSettings(context), context.cwd);
    } catch {
      // 토큰 설정 문제는 color-use-token 에서만 보고한다.
      return {};
    }
    if (definesTokens(tokens, context.filename)) return {};
    const m = ruleMessages(context);
    const { colors } = tokens;

    function report(found, { loc, range }) {
      // 반투명한 색도 불투명한 색에 토큰이 있으면 color-use-token 이 맡는다.
      if (lookupColor(colors, found.value).names.length > 0) return;
      // 같은 값의 CSS 변수나 가까운 토큰이 있으면 다음에 볼 것으로 붙인다. 바꿀지는 사람이 정한다.
      const hint = unknownHint(tokens, found.value, found.utility ?? null);
      if (!hint) {
        context.report({ loc, messageId: "unknown", data: { text: m.unknownColor({ found: found.text }) } });
        return;
      }
      const text = m[hint.messageId]({
        found: found.text,
        raw: false,
        names: hint.labels,
        candidates: hint.candidates.join(", "),
      });
      context.report({ loc, messageId: hint.messageId, data: { text }, suggest: suggestClasses(range, hint.candidates, m) });
    }

    return mergeVisitors(visitStrings(context, findArbitraryColors, report), visitInlineStyleColors(context, report));
  },
};
