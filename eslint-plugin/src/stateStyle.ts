import { AST_NODE_TYPES, ASTUtils, TSESLint, TSESTree } from '@typescript-eslint/utils';
import type * as ts from 'typescript';
import { initialStateOption, kissTypeName } from './stateClasses.js';
import { getTypeInfo, kissImportName, unwrap } from './utils.js';

type Style = 'class' | 'plain';
type Context = Readonly<TSESLint.RuleContext<'style', readonly []>>;

/** Checks root state uses, not fields inside the state. Unknown types are left alone. */
export function stateStyleVisitor(context: Context, preferred: Style) {
  const info = getTypeInfo(context);
  const syntaxStyle = (raw: TSESTree.Node, seen = new Set<TSESTree.Node>()): Style | null => {
    const node = unwrap(raw);
    if (seen.has(node)) return null;
    seen.add(node);
    if (node.type === AST_NODE_TYPES.ClassDeclaration || node.type === AST_NODE_TYPES.ClassExpression) return 'class';
    if (node.type === AST_NODE_TYPES.ObjectExpression || node.type === AST_NODE_TYPES.TSTypeLiteral ||
        node.type === AST_NODE_TYPES.TSInterfaceDeclaration) return 'plain';
    if (node.type === AST_NODE_TYPES.TSTypeAliasDeclaration) return syntaxStyle(node.typeAnnotation, seen);
    if (node.type === AST_NODE_TYPES.TSTypeReference && node.typeName.type === AST_NODE_TYPES.Identifier) {
      return syntaxStyle(node.typeName, seen);
    }
    if (node.type === AST_NODE_TYPES.NewExpression) return syntaxStyle(node.callee, seen);
    if (node.type === AST_NODE_TYPES.Identifier) {
      const def = ASTUtils.findVariable(context.sourceCode.getScope(node), node.name)?.defs[0];
      if (!def) return null;
      if (def.node.type === AST_NODE_TYPES.VariableDeclarator) {
        const annotation = def.node.id.typeAnnotation?.typeAnnotation;
        return annotation ? syntaxStyle(annotation, seen) : def.node.init ? syntaxStyle(def.node.init, seen) : null;
      }
      if (def.type !== 'ImportBinding') return syntaxStyle(def.node, seen);
    }
    return null;
  };
  const typeStyle = (type: ts.Type): Style | null => {
    if (!info) return null;
    if (type.isUnion() || type.isIntersection()) return null;
    if (info.checker.isArrayType(type) || info.checker.isTupleType(type)) return null;
    const declared = (type as ts.TypeReference).target ?? type;
    if (declared.isClass()) {
      // Built-in and library classes are not application state style choices.
      return declared.getSymbol()?.declarations?.some(d => !d.getSourceFile().isDeclarationFile) ? 'class' : null;
    }
    // Object type literals and interfaces, but not functions or primitives.
    const symbol = type.getSymbol();
    if (symbol?.declarations?.some(d => !d.getSourceFile().isDeclarationFile) &&
        !type.getCallSignatures().length && !type.getConstructSignatures().length &&
        symbol.declarations.some(d => 'members' in d || 'properties' in d)) return 'plain';
    return null;
  };
  const check = (node: TSESTree.Node) => {
    const style = info ? typeStyle(info.checker.getTypeAtLocation(info.services.esTreeNodeToTSNodeMap.get(node))) : syntaxStyle(node);
    if (style && style !== preferred) context.report({node, messageId: 'style'});
  };
  return {
    TSTypeReference(node: TSESTree.TSTypeReference) {
      const name = kissTypeName(node.typeName, context);
      if ((name === 'Store' || name === 'KissAction') && node.typeArguments?.params[0]) check(node.typeArguments.params[0]);
    },
    ClassDeclaration(node: TSESTree.ClassDeclaration) {
      if (node.superClass && kissImportName(node.superClass, context) === 'KissAction' && node.superTypeArguments?.params[0]) {
        check(node.superTypeArguments.params[0]);
      }
    },
    ClassExpression(node: TSESTree.ClassExpression) {
      if (node.superClass && kissImportName(node.superClass, context) === 'KissAction' && node.superTypeArguments?.params[0]) {
        check(node.superTypeArguments.params[0]);
      }
    },
    CallExpression(node: TSESTree.CallExpression) {
      const name = kissImportName(node.callee, context);
      if (name !== 'createStore' && name !== 'configureActions' && name !== 'createAction') return;
      const state = node.typeArguments?.params[0] ?? (name === 'createStore' ? initialStateOption(node) : null);
      if (state) check(state);
    },
    NewExpression(node: TSESTree.NewExpression) {
      if (kissImportName(node.callee, context) !== 'Store') return;
      const state = node.typeArguments?.params[0] ?? initialStateOption(node);
      if (state) check(state);
    },
  };
}
