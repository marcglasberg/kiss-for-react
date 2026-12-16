import { AST_NODE_TYPES, ASTUtils, TSESTree } from '@typescript-eslint/utils';
import { ClassNode, fieldsOf, isStateClass } from '../stateClasses.js';
import { createRule, getTypeInfo, memberName, returnedExpressions, unwrap } from '../utils.js';

export default createRule({
  name: 'copy-missing-constructor-argument',
  meta: {
    type: 'problem',
    docs: {
      description: 'Warn when a copy omits optional or defaulted constructor fields.',
    },
    schema: [],
    messages: {
      missingArgument:
        'The `{{method}}` method resets {{fields}} in this copy. Pass the new or existing value for each field to `new {{className}}(...)`.',
    },
  },
  defaultOptions: [],
  create(context) {
    const typeInfo = getTypeInfo(context);

    function checkClass(node: ClassNode) {
      const className = node.id?.name;
      if (!className) return;
      const constructors = node.body.body.filter((m): m is TSESTree.MethodDefinition =>
        m.type === AST_NODE_TYPES.MethodDefinition && m.kind === 'constructor');
      // An overload may supply the same fields through a different set of arguments.
      if (constructors.length !== 1) return;
      const params = constructors[0].value.params;
      const fields = fieldsOf(node).filter(field => field.isOptional && !field.isPrivate &&
        field.declaration.type === AST_NODE_TYPES.TSParameterProperty);
      if (!fields.length || !isStateClass(node, context, typeInfo)) return;

      function checkReturn(expression: TSESTree.Expression, method: string) {
        const result = unwrap(expression);
        if (result.type === AST_NODE_TYPES.ConditionalExpression) {
          checkReturn(result.consequent, method);
          checkReturn(result.alternate, method);
          return;
        }
        if (result.type !== AST_NODE_TYPES.NewExpression ||
          result.callee.type !== AST_NODE_TYPES.Identifier || result.callee.name !== className ||
          result.arguments.some(arg => arg.type === AST_NODE_TYPES.SpreadElement)) return;
        const variable = ASTUtils.findVariable(context.sourceCode.getScope(result.callee), result.callee);
        if (!variable?.defs.some(def => def.node === node)) return;

        const omitted = params.slice(result.arguments.length);
        const missing = fields.filter(field => omitted.some(param => param === field.declaration));
        if (missing.length) context.report({
          node: result,
          messageId: 'missingArgument',
          data: {method, className, fields: missing.map(field => '`' + field.name + '`').join(', ')},
        });
      }

      for (const member of node.body.body) {
        if (member.type !== AST_NODE_TYPES.MethodDefinition || member.static || member.kind !== 'method') continue;
        const name = memberName(member);
        if (name !== 'copy' && name !== 'copyWith') continue;
        for (const expression of returnedExpressions(member.value)) checkReturn(expression, name);
      }
    }

    return {ClassDeclaration: checkClass, ClassExpression: checkClass};
  },
});
