import { AST_NODE_TYPES, ASTUtils, TSESTree } from '@typescript-eslint/utils';
import { isRenderFunction } from '../components.js';
import { isFunctionActionDefinition } from '../functionActions.js';
import { createRule, getTypeInfo, isFunction, unwrap } from '../utils.js';

const globals = new Set(['window', 'globalThis', 'self', 'global']);
const requestMethods = new Set([
  'request', 'get', 'delete', 'head', 'options', 'post', 'put', 'patch', 'postForm', 'putForm', 'patchForm',
]);

function property(node: TSESTree.MemberExpression): string {
  if (!node.computed && node.property.type === AST_NODE_TYPES.Identifier) return node.property.name;
  if (node.property.type === AST_NODE_TYPES.Literal) return String(node.property.value);
  return '';
}

export default createRule({
  name: 'no-fetch-in-component-or-hook',
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Keep fetch and Axios requests out of React components and custom hooks.',
    },
    schema: [],
    messages: {
      request: 'Move the `{{callee}}` request to a Kiss action or a service it calls. ' +
        'Dispatch the action from an event handler or `useStoreEffect`.',
    },
  },
  defaultOptions: [],
  create(context) {
    const info = getTypeInfo(context);
    function definition(id: TSESTree.Identifier) {
      return ASTUtils.findVariable(context.sourceCode.getScope(id), id)?.defs[0];
    }

    function importedName(def: ReturnType<typeof definition>, source: string): string | null {
      if (def?.type !== 'ImportBinding' || def.parent.type !== AST_NODE_TYPES.ImportDeclaration ||
        def.parent.source.value !== source || def.node.type === AST_NODE_TYPES.TSImportEqualsDeclaration) return null;
      if (def.node.type === AST_NODE_TYPES.ImportDefaultSpecifier) return 'default';
      if (def.node.type === AST_NODE_TYPES.ImportNamespaceSpecifier) return '*';
      const name = def.node.imported;
      return name.type === AST_NODE_TYPES.Identifier ? name.name : String(name.value);
    }

    // Follow a local client created with axios.create(), but don't guess from names like api.get().
    function isClient(node: TSESTree.Node, allowInstance = true): boolean {
      if (node.type === AST_NODE_TYPES.MemberExpression) {
        return property(node) === 'default' && node.object.type === AST_NODE_TYPES.Identifier &&
          importedName(definition(node.object), 'axios') === '*';
      }
      if (node.type === AST_NODE_TYPES.Identifier) {
        const def = definition(node);
        if (!def) return node.name === 'axios';
        if (def.type === 'ImportBinding') return importedName(def, 'axios') === 'default';
        if (!allowInstance || def.type !== 'Variable' || def.parent.kind !== 'const' ||
          def.node.id.type !== AST_NODE_TYPES.Identifier || !def.node.init) return false;
        node = unwrap(def.node.init);
      }
      if (!allowInstance || node.type !== AST_NODE_TYPES.CallExpression) return false;
      const callee = unwrap(node.callee);
      return callee.type === AST_NODE_TYPES.MemberExpression && property(callee) === 'create' &&
        isClient(unwrap(callee.object), false);
    }

    function isRequest(callee: TSESTree.Node): boolean {
      if (callee.type === AST_NODE_TYPES.Identifier && callee.name === 'fetch' && !definition(callee)) return true;
      if (callee.type === AST_NODE_TYPES.MemberExpression) {
        const name = property(callee);
        const object = unwrap(callee.object);
        if (name === 'fetch' && object.type === AST_NODE_TYPES.Identifier &&
          globals.has(object.name) && !definition(object)) return true;
        if (requestMethods.has(name)) return isClient(object);
      }
      return isClient(callee);
    }

    function isReactBase(base: TSESTree.Node | null): boolean {
      if (!base) return false;
      if (base.type === AST_NODE_TYPES.Identifier) {
        const name = importedName(definition(base), 'react');
        return name === 'Component' || name === 'PureComponent';
      }
      if (base.type !== AST_NODE_TYPES.MemberExpression || base.object.type !== AST_NODE_TYPES.Identifier ||
        !['Component', 'PureComponent'].includes(property(base))) return false;
      const def = definition(base.object);
      const react = importedName(def, 'react');
      return react === 'default' || react === '*' || (base.object.name === 'React' && !def);
    }

    // Unlike dispatch-in-render, also check effects, event handlers and other nested functions.
    function inComponentOrHook(call: TSESTree.CallExpression): boolean {
      for (let parent: TSESTree.Node | undefined = call.parent; parent; parent = parent.parent) {
        if (isFunction(parent) && isRenderFunction(parent)) return true;
        if (parent.type === AST_NODE_TYPES.ClassBody) return isReactBase(parent.parent.superClass);
        if (parent.type === AST_NODE_TYPES.ObjectExpression && isFunctionActionDefinition(parent, context, info)) return false;
      }
      return false;
    }

    return {
      CallExpression(node) {
        if (isRequest(unwrap(node.callee)) && inComponentOrHook(node)) {
          context.report({
            node: node.callee, messageId: 'request', data: {callee: context.sourceCode.getText(node.callee)},
          });
        }
      },
    };
  },
});
