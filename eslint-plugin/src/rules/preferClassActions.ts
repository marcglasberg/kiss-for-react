import { TSESTree } from '@typescript-eslint/utils';
import { actionNameNode, factoryOf, isFunctionActionDefinition } from '../functionActions.js';
import { createRule, getTypeInfo } from '../utils.js';

export default createRule({
  name: 'prefer-class-actions',
  meta: {
    type: 'suggestion',
    docs: { description: 'Require class actions instead of function actions.' },
    schema: [],
    messages: {
      preferClass: "Define this action as a class to keep the project's action style consistent.",
    },
  },
  defaultOptions: [],
  create(context) {
    const info = getTypeInfo(context);
    const reported = new Set<TSESTree.Node>();
    return {
      ObjectExpression(node) {
        if (!isFunctionActionDefinition(node, context, info)) return;
        const definition = factoryOf(node) ?? node;
        if (reported.has(definition)) return;
        reported.add(definition);
        context.report({ node: actionNameNode(node) ?? definition, messageId: 'preferClass' });
      },
    };
  },
});
