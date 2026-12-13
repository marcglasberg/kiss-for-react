import { enclosingAction, isAbstractAction } from '../functionActions.js';
import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/utils';
import { createRule, getTypeInfo, isTestFile, unwrap } from '../utils.js';
import { isActionClass } from '../errors.js';
import { kissObjectKind } from '../storeUsage.js';

type CastNode = TSESTree.TSAsExpression | TSESTree.TSTypeAssertion;

const storeMembers = new Set(['env', 'deps', 'config']);

// Report only the outer cast. Abstract actions may provide typed getters of their own.
export default createRule({
  name: 'dependencies-cast-in-action',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Use typed action members to access store services and settings.',
    },
    schema: [],
    messages: {
      cast: 'Use `this.{{name}}` without a cast. Specify the types on `KissAction` once in your base action ' +
        'or directly in this action.',
      functionCast: 'Use `this.{{name}}` without a cast. Specify the types once with `configureActions`.',
    },
  },
  defaultOptions: [],
  create(context) {
    if (isTestFile(context)) return {};
    const typeInfo = getTypeInfo(context);

    const check = (node: CastNode) => {
      // Only the outermost cast of a chain is reported.
      if (isCast(outerExpression(node))) return;

      const member = innerExpression(node);
      if (member.type !== AST_NODE_TYPES.MemberExpression || member.computed ||
        member.property.type !== AST_NODE_TYPES.Identifier) return;
      const name = member.property.name;
      if (!storeMembers.has(name)) return;
      if (kissObjectKind(member.object, context, typeInfo) !== 'store') return;

      const classNode = enclosingAction(node, context, typeInfo);
      if (!classNode || isAbstractAction(classNode) || !isActionClass(classNode, context, typeInfo)) return;

      context.report({
        node,
        messageId: classNode.type === AST_NODE_TYPES.ObjectExpression ? 'functionCast' : 'cast',
        data: {name},
      });
    };

    return {
      TSAsExpression: check,
      TSTypeAssertion: check,
    };
  },
});

function isCast(node: TSESTree.Node | undefined): node is CastNode {
  return node?.type === AST_NODE_TYPES.TSAsExpression || node?.type === AST_NODE_TYPES.TSTypeAssertion;
}

/** The parent of the node, skipping parentheses. */
function outerExpression(node: TSESTree.Node): TSESTree.Node | undefined {
  let parent = node.parent;
  while (parent?.type === AST_NODE_TYPES.TSNonNullExpression) parent = parent.parent;
  return parent;
}

/** The expression being cast, skipping nested casts and non-null assertions. */
function innerExpression(node: CastNode): TSESTree.Node {
  return unwrap(node.expression);
}
