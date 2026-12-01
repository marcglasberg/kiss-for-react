import { AST_NODE_TYPES, ASTUtils, TSESTree } from '@typescript-eslint/utils';
import type * as ts from 'typescript';
import { Context, isFunction, kissImportName, TypeInfo, unwrap } from './utils.js';

export type ActionNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression | TSESTree.ObjectExpression;
export type ObjectMember = Exclude<TSESTree.ObjectLiteralElement, TSESTree.SpreadElement>;
export type ActionMethod = TSESTree.MethodDefinition | (ObjectMember & {
  value: TSESTree.FunctionExpression | TSESTree.ArrowFunctionExpression;
});
export type ActionProperty = TSESTree.PropertyDefinition | ObjectMember;

export function actionMembers(node: ActionNode) {
  return node.type === AST_NODE_TYPES.ObjectExpression ? node.properties : node.body.body;
}

/** The declaration that owns the definition, not the supplied `type` value. */
export function factoryOf(node: TSESTree.ObjectExpression) {
  let parent: TSESTree.Node | undefined = node.parent;
  while (parent) {
    if (isFunction(parent)) return parent;
    parent = parent.parent;
  }
  return null;
}

export function actionNameNode(node: ActionNode): TSESTree.Identifier | null {
  if (node.type !== AST_NODE_TYPES.ObjectExpression) return node.id;
  const factory = factoryOf(node);
  if (!factory) return null;
  const declaration = factory.parent;
  if (declaration?.type === AST_NODE_TYPES.VariableDeclarator && declaration.id.type === AST_NODE_TYPES.Identifier)
    return declaration.id;
  return factory.type !== AST_NODE_TYPES.ArrowFunctionExpression ? factory.id : null;
}

export function superClassOf(node: ActionNode) {
  return node.type === AST_NODE_TYPES.ObjectExpression ? null : node.superClass;
}

export function isAbstractAction(node: ActionNode): boolean {
  return node.type !== AST_NODE_TYPES.ObjectExpression && !!node.abstract;
}

function symbolDeclaration(node: ts.Node, info: TypeInfo): ts.Declaration | undefined {
  let symbol = info.checker.getSymbolAtLocation(node);
  if (symbol && (symbol.flags & 2097152) !== 0) symbol = info.checker.getAliasedSymbol(symbol);
  return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
}

export type CreatorOrigin = 'configured' | 'direct' | null;

/** Follow import/export edges before aliases lose their original package information. */
export function isKissExport(node: ts.Node, info: TypeInfo, exportedName: string): boolean {
  const { checker } = info;
  const seen = new Set<ts.Symbol>();
  const fromModule = (module: ts.Expression, imported: string): boolean => {
    if (/^['"]kiss-for-react(?:\/server)?['"]$/.test(module.getText())) return imported === exportedName;
    const symbol = checker.getSymbolAtLocation(module);
    if (!symbol) return false;
    const target = checker.getExportsOfModule(symbol).find(value => value.getName() === imported);
    return !!target && inspect(target);
  };
  const inspect = (symbol: ts.Symbol): boolean => {
    if (seen.has(symbol)) return false;
    seen.add(symbol);
    for (const declaration of symbol.declarations ?? []) {
      const specifier = declaration as ts.ImportSpecifier | ts.ExportSpecifier;
      if (!specifier.name) continue;
      let parent: ts.Node | undefined = declaration.parent;
      while (parent && parent !== declaration.getSourceFile()) {
        const module = (parent as ts.ImportDeclaration | ts.ExportDeclaration).moduleSpecifier;
        if (module) {
          if (fromModule(module, (specifier.propertyName ?? specifier.name).getText())) return true;
          break;
        }
        parent = parent.parent;
      }
    }
    return false;
  };
  const symbol = checker.getSymbolAtLocation(node);
  if (symbol && inspect(symbol)) return true;
  const access = node as ts.PropertyAccessExpression;
  if (access.expression && access.name) {
    return (checker.getSymbolAtLocation(access.expression)?.declarations ?? []).some(declaration => {
      const module = declaration.parent?.parent as ts.ImportDeclaration | undefined;
      return !!module?.moduleSpecifier && fromModule(module.moduleSpecifier, access.name.getText());
    });
  }
  return false;
}

function creatorOriginTs(node: ts.Node, info: TypeInfo, seen = new Set<ts.Node>()): CreatorOrigin {
  if (seen.has(node)) return null;
  seen.add(node);
  if (isKissExport(node, info, 'createAction')) return 'direct';
  const declaration = symbolDeclaration(node, info) as ts.VariableDeclaration | undefined;
  const initializer = declaration?.initializer as ts.CallExpression | undefined;
  if (initializer?.arguments && initializer.expression && isKissExport(initializer.expression, info, 'configureActions')) return 'configured';
  return declaration?.initializer ? creatorOriginTs(declaration.initializer, info, seen) : null;
}

export function creatorOrigin(node: TSESTree.Node, context: Context, info: TypeInfo | null,
  seen = new Set<TSESTree.Node>()): CreatorOrigin {
  node = unwrap(node);
  if (seen.has(node)) return null;
  seen.add(node);
  if (kissImportName(node, context) === 'createAction') return 'direct';
  if (node.type === AST_NODE_TYPES.CallExpression && kissImportName(node.callee, context) === 'configureActions') return 'configured';
  if (node.type === AST_NODE_TYPES.Identifier) {
    const def = ASTUtils.findVariable(context.sourceCode.getScope(node), node.name)?.defs[0];
    if (def?.type === 'Variable' && def.node.init) {
      const origin = creatorOrigin(def.node.init, context, info, seen);
      if (origin) return origin;
    }
  }
  return info ? creatorOriginTs(info.services.esTreeNodeToTSNodeMap.get(node), info) : null;
}

export function isFunctionActionDefinition(node: TSESTree.ObjectExpression, context: Context, info: TypeInfo | null): boolean {
  const parent = node.parent;
  return parent?.type === AST_NODE_TYPES.CallExpression && parent.arguments[0] === node &&
    creatorOrigin(parent.callee, context, info) !== null;
}

/** Same-file factory source. Imported source is inspected separately through TypeScript. */
export function definitionOfFactory(reference: TSESTree.Node, context: Context, info: TypeInfo | null): TSESTree.ObjectExpression | null {
  reference = unwrap(reference);
  if (reference.type !== AST_NODE_TYPES.Identifier) return null;
  const def = ASTUtils.findVariable(context.sourceCode.getScope(reference), reference.name)?.defs[0];
  const fn = def?.type === 'FunctionName' ? def.node : def?.type === 'Variable' ? def.node.init : null;
  if (!fn || !isFunction(fn) || !fn.body) return null;
  const result: TSESTree.ObjectExpression[] = [];
  const visit = (node: TSESTree.Node) => {
    if (node.type === AST_NODE_TYPES.CallExpression && creatorOrigin(node.callee, context, info)) {
      const first = node.arguments[0];
      if (first?.type === AST_NODE_TYPES.ObjectExpression) result.push(first);
    }
    if (node.type === AST_NODE_TYPES.BlockStatement) for (const statement of node.body) visit(statement);
    if (node.type === AST_NODE_TYPES.ReturnStatement && node.argument) visit(unwrap(node.argument));
  };
  visit(fn.body);
  return result.length === 1 ? result[0] : null;
}

/** Imported factories retain source analysis even though their result is only KissAction. */
export function tsDefinitionOfFactory(reference: ts.Node, info: TypeInfo): ts.ObjectLiteralExpression | null {
  const declaration = symbolDeclaration(reference, info);
  if (!declaration) return null;
  const fn = ((declaration as ts.VariableDeclaration).initializer ?? declaration) as ts.FunctionLikeDeclaration;
  if (!fn.body) return null;
  const results: ts.ObjectLiteralExpression[] = [];
  const visit = (node: ts.Node) => {
    const call = node as ts.CallExpression;
    if (call.arguments && call.expression && creatorOriginTs(call.expression, info)) {
      const first = call.arguments[0] as ts.ObjectLiteralExpression | undefined;
      if (first?.properties) results.push(first);
      return;
    }
    node.forEachChild(visit);
  };
  visit(fn.body);
  return results.length === 1 ? results[0] : null;
}

export function enclosingAction(node: TSESTree.Node, context: Context, info: TypeInfo | null): ActionNode | null {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === AST_NODE_TYPES.ClassDeclaration || parent.type === AST_NODE_TYPES.ClassExpression) return parent;
    if (parent.type === AST_NODE_TYPES.ObjectExpression && isFunctionActionDefinition(parent, context, info)) return parent;
  }
  return null;
}
