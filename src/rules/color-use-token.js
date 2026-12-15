import { colorReason, isSafeColorReplace } from "../core/action.js";
import { findArbitraryColors } from "../core/classes.js";
import {
  cssColorPrefixes,
  lookupColor,
  classableTokens,
  selectColorTokens,
  tokenValue,
  utilityColorPrefixes,
} from "../core/tokens.js";
import { definesTokens, loadTokens } from "./load-tokens.js";
import { ruleSettings } from "./settings.js";
import { ruleMessages, suggestClasses, TEXT } from "./suggest.js";
import { visitStrings } from "./visit-strings.js";
import { mergeVisitors, visitInlineStyleColors } from "./visit-style.js";

/** @type {import("eslint").Rule.RuleModule} */
export default {
  meta: {
    type: "problem",
    docs: { description: "Use the token instead of writing its color as a hex value" },
    fixable: "code",
    hasSuggestions: true,
    schema: [],
    messages: {
      useToken: TEXT, useTokenConflict: TEXT, useTokenContext: TEXT,
      useTokenThemed: TEXT,
      useTokenAlpha: TEXT,
      useTokenData: TEXT,
      useTokenClassOnly: TEXT,
      useTokenVarOnly: TEXT,
      replace: TEXT,
      tokensConfig: TEXT,
    },
  },
  create(context) {
    let tokens;
    try {
      tokens = loadTokens(ruleSettings(context), context.cwd);
    } catch (error) {
      return {
        Program(node) {
          context.report({ node, messageId: "tokensConfig", data: { text: error.message } });
        },
      };
    }
    if (definesTokens(tokens, context.filename)) return {};
    const m = ruleMessages(context);
    const { colors, themed, prefer, classOnly } = tokens;

    function report(found, { loc, range, classContext }, tokenNames, candidates, opacity, varOnly = false) {
      const messageId = colorReason({
        utility: found.utility, v3Prefix: tokens.v3Prefix, classContext, candidates, opacity, varOnly, data: found.kind === "data",
        themed: tokenNames.some((name) => themed.has(name)),
      });
      context.report({
        loc,
        messageId,
        data: {
          text: m[messageId]({ found: found.text, tokens: tokenNames.join(", "), candidates: candidates.join(", "), opacity }),
        },
        // 바꿔도 화면이 같은 것만 자동 수정으로 낸다. 나머지는 사람이 고르도록 제안으로만 둔다.
        ...(isSafeColorReplace(messageId, candidates.length)
          ? { fix: (fixer) => fixer.replaceTextRange(range, candidates[0]) }
          : {}),
        suggest: suggestClasses(range, candidates, m),
      });
    }

    return mergeVisitors(
      visitStrings(context, findArbitraryColors, (found, where) => {
        const { names, opacity } = lookupColor(colors, found.value);
        if (names.length === 0) return;
        // @theme 밖에만 선언된 토큰은 그 이름의 클래스가 없다.
        const classable = classableTokens(names, tokens, found.utility, opacity);
        const tokenNames = selectColorTokens(classable.names, prefer, utilityColorPrefixes(found.utility, tokens.v3Prefix));
        const candidates = tokenNames.map(classable.toClass).filter((candidate) => candidate !== null);
        report(found, where, tokenNames, candidates, opacity, classable.varOnly);
      }),
      // 스타일과 색 속성의 값은 클래스가 아니라 var(--토큰) 으로 바꾼다. Tailwind 는 소스에서 쓴 var() 의 변수를 내보낸다.
      visitInlineStyleColors(context, (found, where) => {
        const { names: known, opacity } = lookupColor(colors, found.value);
        if (known.length === 0) return;
        // 클래스로만 쓸 수 있는 토큰은 스타일 값을 대신할 수 없다. 그래도 직접 쓴 색이라는 것은 알린다.
        const names = known.filter((name) => !classOnly.has(name));
        if (names.length === 0) {
          const text = m.useTokenClassOnly({ found: found.text, tokens: known.join(", ") });
          context.report({ loc: where.loc, messageId: "useTokenClassOnly", data: { text } });
          return;
        }
        const tokenNames = selectColorTokens(names, prefer, cssColorPrefixes(found.property));
        report(found, where, tokenNames, tokenNames.map((name) => tokenValue(name, tokens, opacity)), opacity);
      }),
    );
  },
};
