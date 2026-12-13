import { AST_NODE_TYPES, ASTUtils, TSESTree } from '@typescript-eslint/utils';
import { ClassNode, classNameOf, isStateClass, stateClassDecorators } from '../stateClasses.js';
import { createRule, getTypeInfo, memberName, unwrap } from '../utils.js';

/** Only own names count. A getter supplies a name that Kiss will check at runtime. */
function nameSources(node: ClassNode, decorators: TSESTree.Decorator[]) {
  const sources: (TSESTree.Node | null)[] = [];
  for (const member of node.body.body) {
    if (!('static' in member) || !member.static || memberName(member) !== 'typeName') continue;
    if (member.type === AST_NODE_TYPES.MethodDefinition && member.kind === 'get') sources.push(null);
    if (member.type === AST_NODE_TYPES.PropertyDefinition && member.value) sources.push(member.value);
  }
  for (const {expression} of decorators) {
    if (expression.type === AST_NODE_TYPES.CallExpression && expression.arguments.length)
      sources.push(expression.arguments[0]);
  }
  return sources;
}

export default createRule({
  name: 'missing-type-name',
  meta: {
    type: 'suggestion',
    docs: { description: 'Require a stable name on state classes for ClassPersistor.' },
    schema: [],
    messages: {
      missing: 'ClassPersistor needs a stable name for `{{className}}`. Use ' +
        '"static readonly typeName = \'{{className}}\';" or @stateClass(\'{{className}}\'). ' +
        'Keep the previous saved name if the class was renamed.',
      conflict: 'The saved names for `{{className}}` disagree. Use the same name in @stateClass and static typeName.',
    },
  },
  defaultOptions: [],
  create(context) {
    const typeInfo = getTypeInfo(context);
    const check = (node: ClassNode) => {
      if (!isStateClass(node, context, typeInfo)) return;
      const sources = nameSources(node, stateClassDecorators(node, context, typeInfo));
      const names = new Set<string>();
      const report = (messageId: 'missing' | 'conflict') =>
        context.report({node: node.id ?? node, messageId, data: {className: classNameOf(node)}});
      if (!sources.length) return report('missing');
      for (const source of sources) {
        if (!source) continue;
        const result = ASTUtils.getStaticValue(unwrap(source), context.sourceCode.getScope(source));
        if (!result) continue;
        const name = result.value;
        if (typeof name !== 'string' || !name || name.startsWith('@')) return report('missing');
        names.add(name);
      }
      if (names.size > 1) report('conflict');
    };
    return {ClassDeclaration: check, ClassExpression: check};
  },
});
