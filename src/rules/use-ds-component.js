import path from "node:path";
import { replacementNames } from "../config.js";
import { ruleSettings } from "./settings.js";
import { ruleMessages, TEXT } from "./suggest.js";

// 자식을 렌더링해야 알 수 있는 경우에는 후보를 좁히지 않는다.
function childKind(node) {
  if (node.attributes.some((attr) => attr.name?.name === "children")) return null;
  const children = node.parent.children.filter((child) =>
    !(child.type === "JSXText" && !child.value.trim()) && child.expression?.type !== "JSXEmptyExpression",
  );
  if (children.some((child) => child.type === "JSXText")) return "other";
  if (children.length === 0) return "other";
  const name = children[0].openingElement?.name.name;
  if (children.length === 1 && typeof name === "string" && /^(?:svg|Icon.*|.*Icon)$/.test(name)) return "icon-only";
  return null;
}

export function matchComponents(node, replacement) {
  const spread = node.attributes.some((attr) => attr.type === "JSXSpreadAttribute");
  let dynamicAttribute;
  const options = Array.isArray(replacement) ? replacement : [replacement];
  const matches = options.filter((option) => {
    let unknown;
    for (const [name, allowed] of Object.entries(option.when ?? {})) {
      // 마지막 spread 뒤에 직접 적힌 값만 확실하다.
      const attr = node.attributes.findLast((item) => item.type === "JSXSpreadAttribute" || item.name.name === name);
      const literal = attr?.value?.type === "JSXExpressionContainer" ? attr.value.expression : attr?.value;
      if (attr?.type === "JSXSpreadAttribute" || (literal && literal.type !== "Literal")) {
        unknown ??= name;
        continue;
      }
      const actual = attr ? literal?.value : null;
      if ((attr && typeof actual !== "string") || !allowed.includes(actual)) return false;
    }
    if (option.children) {
      const kind = spread ? null : childKind(node);
      if (kind && kind !== option.children) return false;
      if (!kind) unknown ??= "children";
    }
    dynamicAttribute ??= unknown;
    return true;
  });
  return {
    names: replacementNames(matches),
    uncertain: spread || dynamicAttribute !== undefined,
    dynamicAttribute: spread ? undefined : dynamicAttribute,
  };
}

// CLI는 같은 AST에서 고른 후보를 받는다. 메시지를 다시 해석하거나 태그만 고치는 ESLint 제안을 만들지 않는다.
export function createComponentRule(onMatch) {
  return {
    meta: {
      type: "problem",
      docs: { description: "Use the design system component instead of a raw tag" },
      schema: [],
      messages: { useComponent: TEXT, useComponentAsk: TEXT },
    },
    create(context) {
      const { components, root } = ruleSettings(context).designsnitch ?? {};
      if (!components?.path || !components.replaces) return {};
      const dsDir = path.resolve(context.cwd, root ?? ".", components.path);
      const file = path.resolve(context.cwd, context.filename);
      if (file.startsWith(dsDir + path.sep)) return {};
      const m = ruleMessages(context);
      return {
        JSXOpeningElement(node) {
          const tag = node.name.name;
          if (node.name.type !== "JSXIdentifier" || !Object.hasOwn(components.replaces, tag)) return;
          const { names, uncertain, dynamicAttribute } = matchComponents(node, components.replaces[tag]);
          if (!names.length) return;
          onMatch?.(file, node.name.loc.start, names);
          const messageId = uncertain ? "useComponentAsk" : "useComponent";
          context.report({
            node: node.name,
            messageId,
            data: { text: m[messageId]({ tag, component: names.join(", "), path: components.path, dynamicAttribute }) },
          });
        },
      };
    },
  };
}

export default createComponentRule();
