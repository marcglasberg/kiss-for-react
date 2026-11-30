import { AST_NODE_TYPES, ASTUtils, TSESTree } from '@typescript-eslint/utils';
import { actionNameNode, isFunctionActionDefinition } from '../functionActions.js';
import { Context, createRule, getTypeInfo, unwrap, walk } from '../utils.js';

export default createRule({
  name: 'function-action-definition',
  meta: {
    type: 'problem',
    docs: { description: 'Check function action identity and the receiver of arrow callbacks.' },
    schema: [],
    messages: {
      identity: 'The `type` member must refer to the enclosing action factory `{{name}}`.',
      receiver: 'This arrow captures an outer `this`. Use an ordinary action method to access the action instance.',
    },
  },
  defaultOptions: [],
  create(context) {
    const info = getTypeInfo(context);
    return {
      ObjectExpression(node) {
        if (!isFunctionActionDefinition(node, context, info)) return;
        const factory = actionNameNode(node);
        for (const member of node.properties) {
          if (member.type !== AST_NODE_TYPES.Property) continue;
          if (!member.computed && member.key.type === AST_NODE_TYPES.Identifier && member.key.name === 'type' &&
            factory && member.value.type === AST_NODE_TYPES.Identifier) {
            if (identity(factory, context) !== identity(member.value, context))
              context.report({ node: member.value, messageId: 'identity', data: { name: factory.name } });
          }
          if (member.value.type !== AST_NODE_TYPES.ArrowFunctionExpression) continue;
          const arrow = member.value;
          walk(arrow.body, expression => {
            if (expression.type !== AST_NODE_TYPES.ThisExpression) return;
            for (let parent: TSESTree.Node | undefined = expression.parent; parent && parent !== arrow; parent = parent.parent) {
              if (parent.type === AST_NODE_TYPES.FunctionExpression || parent.type === AST_NODE_TYPES.FunctionDeclaration) return;
            }
            context.report({ node: expression, messageId: 'receiver' });
          }, true);
        }
      },
    };
  },
});

function identity(node: TSESTree.Identifier, context: Context, seen = new Set<TSESTree.Node>()): ReturnType<typeof ASTUtils.findVariable> {
  const variable = ASTUtils.findVariable(context.sourceCode.getScope(node), node.name);
  if (seen.has(node)) return variable;
  seen.add(node);
  const def = variable?.defs[0];
  if (def?.type === 'FunctionName' && def.node.type === AST_NODE_TYPES.FunctionExpression &&
    def.node.parent.type === AST_NODE_TYPES.VariableDeclarator && def.node.parent.id.type === AST_NODE_TYPES.Identifier)
    return identity(def.node.parent.id, context, seen);
  if (def?.type === 'Variable' && def.parent.kind === 'const' && def.node.init) {
    const initializer = unwrap(def.node.init);
    if (initializer.type === AST_NODE_TYPES.Identifier) return identity(initializer, context, seen);
  }
  return variable;
}
