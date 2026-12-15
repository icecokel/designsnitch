/**
 * 문자열과 템플릿 리터럴마다 find 로 클래스를 찾고, 찾은 것마다 onFound 를 부르는 visitor 를 만든다.
 * @template {{ index: number, text: string }} T
 * @param {import("eslint").Rule.RuleContext} context
 * @param {(text: string) => T[]} find
 * @param {(found: T, where: { loc: import("estree").SourceLocation, range: [number, number], classContext: boolean }) => void} onFound
 */
export function visitStrings(context, find, onFound) {
  const { sourceCode } = context;

  function check(node) {
    // 값이 아니라 소스 텍스트를 훑어야 이스케이프가 있어도 위치가 정확하다.
    for (const found of find(sourceCode.getText(node))) {
      const start = node.range[0] + found.index;
      const end = start + found.text.length;
      onFound(found, {
        classContext: isClassContext(node),
        loc: { start: sourceCode.getLocFromIndex(start), end: sourceCode.getLocFromIndex(end) },
        range: [start, end],
      });
    }
  }

  return {
    Literal(node) {
      if (typeof node.value === "string") check(node);
    },
    TemplateElement: check,
  };
}

// 모든 문자열은 검사하되 클래스 용도를 아는 자리에서만 자동 수정한다.
export function isClassContext(node) {
  for (let current = node; current?.parent; current = current.parent) {
    const parent = current.parent;
    switch (parent.type) {
      case "JSXAttribute":
        return ["class", "className"].includes(parent.name.name);
      case "CallExpression":
        return ["cn", "cx", "clsx", "cva", "tv", "classNames", "twMerge"].includes(parent.callee.name);
      case "ConditionalExpression":
        if (parent.test === current) return false;
        break;
      case "LogicalExpression":
        if (parent.operator === "&&" && parent.left === current) return false;
        break;
      case "Property":
        if (parent.computed || parent.key === current) return false;
        break;
      case "TemplateLiteral":
      case "JSXExpressionContainer":
      case "ArrayExpression":
      case "ObjectExpression":
      case "TSAsExpression":
      case "TSSatisfiesExpression":
        break;
      default:
        return false;
    }
  }
  return false;
}
