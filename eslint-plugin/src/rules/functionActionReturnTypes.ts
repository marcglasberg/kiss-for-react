import { AST_NODE_TYPES, ASTUtils, TSESTree } from '@typescript-eslint/utils';
import type * as ts from 'typescript';
import { creatorOrigin, factoryOf, isFunctionActionDefinition } from '../functionActions.js';
import { Context, createRule, getTypeInfo, intrinsicName, isAnyOrUnknown, isFunction, kissImportName, TypeInfo, unwrap, walk } from '../utils.js';

const callbacks = new Set([
  'before', 'after', 'wrapError', 'wrapReduce', 'abortDispatch', 'abortReduce',
  'hasInternet', 'noInternetException', 'nonReentrantKeyParams', 'computeNonReentrantKey',
  'debounceLockBuilder', 'ignoreOldKeyParams', 'computeIgnoreOldKey', 'throttleLockBuilder',
  'freshKeyParams', 'computeFreshKey', 'sequentialKeyParams', 'discardQueueOnError',
  'createPollingAction', 'pollingKeyParams', 'computePollingKey', 'shouldRetry', 'toString',
]);

export default createRule({
  name: 'function-action-return-types',
  meta: {
    type: 'suggestion',
    docs: { description: 'Require return annotations that preserve function action member inference.' },
    schema: [],
    messages: {
      reducer: 'Annotate the reducer return to preserve action type inference: `reduce(): State` or `async reduce(): AsyncReducer<State>`.',
      getter: 'Annotate the getter return, such as `get doubled(): number`, to preserve the getter, setter, and action member types.',
      callback: 'Annotate the `{{name}}` return to preserve custom action member inference: `abortReduce(...): boolean`, `shouldRetry(...): boolean`, or `createPollingAction(): KissAction<State>`.',
      factory: 'This action uses createAction directly. Annotate the factory return as KissAction<State> to preserve state and member inference.',
      redundantFactory: 'This creator already has its state type from configureActions. Remove the KissAction<State> return annotation and let TypeScript infer the return.',
      dependentReturn: 'The return of `{{name}}` depends on the action receiver. Add its concrete return type so custom action members retain their types.',
      unsafeReturn: 'This return annotation uses any and hides action member types. Use the concrete return type; do not use any to bypass inference.',
      inference: 'Kiss could not infer this function action safely. Annotate the returns of callbacks that depend on custom members and check getter annotations. Keep the configured factory return inferred.',
    },
  },
  defaultOptions: [],
  create(context) {
    if (!/\.[cm]?tsx?$/.test(context.filename)) return {};
    const info = getTypeInfo(context);
    const reported = new Set<TSESTree.Node>();
    let diagnostics: readonly ts.Diagnostic[] | undefined;
    return {
      ObjectExpression(node) {
        if (!isFunctionActionDefinition(node, context, info)) return;
        const call = node.parent;
        const factory = factoryOf(node);
        let annotationReported = false;
        const report = (member: TSESTree.Node, messageId: 'reducer' | 'getter' | 'callback' | 'dependentReturn' | 'unsafeReturn', name: string) => {
          annotationReported = true;
          context.report({node: member, messageId, data: {name}});
        };
        if (call.type === AST_NODE_TYPES.CallExpression && factory && !reported.has(factory)) {
          const origin = creatorOrigin(call.callee, context, info);
          const annotation = actionReturn(factory, call, context, info);
          if (origin === 'direct' && annotation === 'invalid' || origin === 'configured' && annotation === 'same') {
            reported.add(factory);
            context.report({ node: factory.returnType ?? factory, messageId: origin === 'direct' ? 'factory' : 'redundantFactory' });
            annotationReported = true;
          } else if (origin === 'configured' && factory.returnType && usesAny(factory.returnType.typeAnnotation, info)) {
            report(factory.returnType, 'unsafeReturn', 'factory');
          }
        }
        for (const member of node.properties) {
          if (member.type !== AST_NODE_TYPES.Property) continue;
          const name = !member.computed && (member.key.type === AST_NODE_TYPES.Identifier
            ? member.key.name : member.key.type === AST_NODE_TYPES.Literal ? member.key.value : null);
          if (name === 'type') continue;
          const callback = typeof name === 'string' && ['abortReduce', 'shouldRetry', 'createPollingAction'].includes(name);
          if (member.kind === 'set') continue;
          const required = member.kind === 'get' || name === 'reduce' || callback;
          let fn: TSESTree.Node = unwrap(member.value);
          if (fn.type === AST_NODE_TYPES.Identifier) {
            const def = ASTUtils.findVariable(context.sourceCode.getScope(fn), fn.name)?.defs[0];
            const declaration = def?.type === 'FunctionName' ? def.node : def?.type === 'Variable' ? def.node.init : null;
            if (declaration) fn = unwrap(declaration);
            else if (info) {
              const tsNode = info.services.esTreeNodeToTSNodeMap.get(fn);
              const signature = info.checker.getTypeAtLocation(tsNode).getCallSignatures()[0];
              const declaration = signature?.declaration as ts.FunctionLikeDeclaration | undefined;
              if (declaration?.type && containsAny(info.checker.getTypeFromTypeNode(declaration.type), info))
                report(member, 'unsafeReturn', String(name));
              else if (required && declaration?.body && !declaration.type) report(member, callback ? 'callback' : 'reducer', String(name));
              continue;
            }
          }
          if (!isFunction(fn)) continue;
          if (fn.returnType) {
            if (usesAny(fn.returnType.typeAnnotation, info)) report(member, 'unsafeReturn', String(name));
          } else if (required) {
            report(member, member.kind === 'get' ? 'getter' : callback ? 'callback' : 'reducer', String(name));
          } else if (typeof name === 'string' && callbacks.has(name) && returnsReceiverValue(fn, context)) {
            report(member, 'dependentReturn', name);
          }
        }
        // Some dependencies are indirect or imported. The Kiss diagnostic also catches
        // inference cycles that cannot be proved by the syntax-only check above.
        if (info && factory && !annotationReported) {
          const owner = factory.parent.type === AST_NODE_TYPES.VariableDeclarator ? factory.parent : factory;
          const tsFactory = info.services.esTreeNodeToTSNodeMap.get(owner);
          diagnostics ??= info.services.program.getSemanticDiagnostics(tsFactory.getSourceFile());
          if (diagnostics.some(error => [7022, 7023, 7024].includes(error.code) && error.start !== undefined &&
            error.start >= tsFactory.getStart() && error.start < tsFactory.end)) {
            context.report({node, messageId: 'inference'});
          }
        }
      },
    };
  },
});

function usesAny(annotation: TSESTree.TypeNode, info: TypeInfo | null): boolean {
  let explicitAny = false;
  walk(annotation, node => {if (node.type === AST_NODE_TYPES.TSAnyKeyword) explicitAny = true;}, true);
  if (explicitAny) return true;
  if (!info) return false;
  const type = info.checker.getTypeFromTypeNode(info.services.esTreeNodeToTSNodeMap.get(annotation) as ts.TypeNode);
  return containsAny(type, info);
}

function containsAny(type: ts.Type, info: TypeInfo): boolean {
  const seen = new Set<ts.Type>();
  const inspect = (value: ts.Type): boolean => {
    if (seen.has(value)) return false;
    seen.add(value);
    if (intrinsicName(value) === 'any') return true;
    if (value.isUnionOrIntersection()) return value.types.some(inspect);
    if ((value as ts.TypeReference).target && info.checker.getTypeArguments(value as ts.TypeReference).some(inspect)) return true;
    return value.getCallSignatures().some(signature => inspect(info.checker.getReturnTypeOfSignature(signature)));
  };
  return inspect(type);
}

function returnsReceiverValue(fn: TSESTree.FunctionLike, context: Context): boolean {
  let dependent = false;
  const seen = new Set<TSESTree.Node>();
  const inspect = (node: TSESTree.Node) => {
    if (seen.has(node)) return;
    seen.add(node);
    walk(node, value => {
      if (value.type === AST_NODE_TYPES.ThisExpression) {
        // A nested arrow keeps the action receiver; an unrelated ordinary function
        // has its own receiver and cannot create this inference dependency.
        for (let owner: TSESTree.Node | undefined = value.parent; owner; owner = owner.parent) {
          if (isFunction(owner) && owner.type !== AST_NODE_TYPES.ArrowFunctionExpression) {
            if (owner === fn) dependent = true;
            break;
          }
        }
      }
      if (value.type !== AST_NODE_TYPES.Identifier) return;
      const def = ASTUtils.findVariable(context.sourceCode.getScope(value), value.name)?.defs[0];
      if (def?.type === 'Variable' && def.parent.kind === 'const' && def.node.init) inspect(def.node.init);
    }, true);
  };
  if (!fn.body) return false;
  if (fn.body.type !== AST_NODE_TYPES.BlockStatement) inspect(fn.body);
  else walk(fn.body, node => {
    if (node.type === AST_NODE_TYPES.ReturnStatement && node.argument) inspect(node.argument);
  });
  return dependent;
}

function actionReturn(factory: TSESTree.FunctionLike, call: TSESTree.CallExpression, context: Context,
  info: TypeInfo | null): 'same' | 'action' | 'invalid' | 'unresolved' {
  const annotation = factory.returnType?.typeAnnotation;
  if (!annotation) return 'invalid';
  if (!info) {
    if (annotation.type !== AST_NODE_TYPES.TSTypeReference) return 'invalid';
    // Resolve type aliases with the compiler; do not guess from their spelling.
    if (kissImportName(annotation.typeName, context) !== 'KissAction') return 'unresolved';
    const state = annotation.typeArguments?.params[0];
    if (!state || [AST_NODE_TYPES.TSAnyKeyword, AST_NODE_TYPES.TSUnknownKeyword, AST_NODE_TYPES.TSObjectKeyword].some(kind => state.type === kind)) return 'invalid';
    const configured = configuredState(call.callee, context);
    return configured && context.sourceCode.getText(state) === configured ? 'same' : 'action';
  }
  const node = info.services.esTreeNodeToTSNodeMap.get(annotation) as ts.TypeNode;
  const type = info.checker.getTypeFromTypeNode(node);
  const result = info.checker.getTypeAtLocation(info.services.esTreeNodeToTSNodeMap.get(call));
  const reference = type as ts.TypeReference;
  const actual = result as ts.TypeReference;
  // The call is already verified as a Kiss creator. Compare symbols, not class names.
  if (isAnyOrUnknown(type) || !reference.target || reference.target !== actual.target) return 'invalid';
  const state = info.checker.getTypeArguments(reference)[0];
  if (!state || isAnyOrUnknown(state) || ['object', '{}'].includes(info.checker.typeToString(state))) return 'invalid';
  return info.checker.isTypeAssignableTo(type, result) && info.checker.isTypeAssignableTo(result, type) ? 'same' : 'action';
}

function configuredState(node: TSESTree.Node, context: Context, seen = new Set<TSESTree.Node>()): string | null {
  node = unwrap(node);
  if (seen.has(node)) return null;
  seen.add(node);
  if (node.type === AST_NODE_TYPES.CallExpression && kissImportName(node.callee, context) === 'configureActions') {
    const type = node.typeArguments?.params[0];
    return type ? context.sourceCode.getText(type) : null;
  }
  if (node.type !== AST_NODE_TYPES.Identifier) return null;
  const def = ASTUtils.findVariable(context.sourceCode.getScope(node), node.name)?.defs[0];
  return def?.type === 'Variable' && def.node.init ? configuredState(def.node.init, context, seen) : null;
}
