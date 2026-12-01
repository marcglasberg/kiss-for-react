import { AST_NODE_TYPES, ASTUtils, TSESTree } from '@typescript-eslint/utils';
import { isKissExport } from '../functionActions.js';
import { Context, createRule, getTypeInfo, kissImportName, TypeInfo, unwrap } from '../utils.js';

// Only the actual KissAction export is eligible. Any intervening class may supply
// inherited behavior: function actions cannot extend custom or specialized bases.
function isDirectKissAction(node: TSESTree.Node, context: Context, info: TypeInfo | null,
  seen = new Set<TSESTree.Node>()): boolean {
  node = unwrap(node);
  if (seen.has(node)) return false;
  seen.add(node);
  if (kissImportName(node, context) === 'KissAction') return true;
  if (node.type === AST_NODE_TYPES.Identifier) {
    const def = ASTUtils.findVariable(context.sourceCode.getScope(node), node.name)?.defs[0];
    if (def?.type === 'Variable' && def.parent.kind === 'const' && def.node.init)
      return isDirectKissAction(def.node.init, context, info, seen);
  }
  return !!info && isKissExport(info.services.esTreeNodeToTSNodeMap.get(node), info, 'KissAction');
}

export default createRule({
  name: 'prefer-function-actions',
  meta: {
    type: 'suggestion',
    docs: { description: 'Require function actions where no custom class inheritance is needed.' },
    schema: [],
    messages: {
      preferFunction: "Define this action with createAction to keep the project's action style consistent.",
    },
  },
  defaultOptions: [],
  create(context) {
    const info = getTypeInfo(context);
    const check = (node: TSESTree.ClassDeclaration | TSESTree.ClassExpression) => {
      if (node.abstract || !node.superClass || !isDirectKissAction(node.superClass, context, info)) return;
      const parent = node.parent;
      const name = node.id ?? (parent.type === AST_NODE_TYPES.VariableDeclarator &&
        parent.id.type === AST_NODE_TYPES.Identifier ? parent.id : null);
      context.report({ node: name ?? node, messageId: 'preferFunction' });
    };
    return { ClassDeclaration: check, ClassExpression: check };
  },
});
