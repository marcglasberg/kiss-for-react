import { isFunctionActionDefinition } from '../functionActions.js';
import { AST_NODE_TYPES, ASTUtils, TSESLint, TSESTree } from '@typescript-eslint/utils';
import type * as ts from 'typescript';
import { asyncReducerOf } from './asyncReducers.js';
import { createRule, getTypeInfo, isFunction, isKissActionClass, kissImportName, memberName, returnedExpressions, TypeInfo } from '../utils.js';
import { ClassNode, isKissStoreType, isStateClass } from '../stateClasses.js';

type Context = Readonly<TSESLint.RuleContext<string, readonly unknown[]>>;
type Variable = TSESLint.Scope.Variable;
type FunctionNode = TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression | TSESTree.FunctionDeclaration;

// ts.SymbolFlags.GetAccessor. TypeScript is an optional dependency.
const GET_ACCESSOR = 32768;

const MUTATORS = {
  array: new Set(['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin']),
  map: new Set(['set', 'delete', 'clear', 'getOrInsert', 'getOrInsertComputed']),
  set: new Set(['add', 'delete', 'clear']),
  date: new Set(['setTime', 'setYear', ...['FullYear', 'Month', 'Date', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']
    .flatMap(part => ['set' + part, 'setUTC' + part])]),
  params: new Set(['append', 'delete', 'set', 'sort']),
  typedArray: new Set(['set', 'setFromBase64', 'setFromHex', 'copyWithin', 'fill', 'reverse', 'sort']),
  dataView: new Set(['setInt8', 'setInt16', 'setInt32', 'setUint8', 'setUint16', 'setUint32',
    'setBigInt64', 'setBigUint64', 'setFloat16', 'setFloat32', 'setFloat64']),
  buffer: new Set(['resize', 'transfer', 'transferToFixedLength', 'grow']),
};
type Kind = keyof typeof MUTATORS | 'other' | 'unknown';
const MUTATOR_NAMES = new Set(Object.values(MUTATORS).flatMap(methods => [...methods]));
const ATOMIC_WRITES = new Set(['add', 'and', 'compareExchange', 'exchange', 'or', 'store', 'sub', 'xor']);
const TYPED_ARRAY = /^(?:(?:Int|Uint)(?:8|16|32)|Uint8Clamped|BigInt64|BigUint64|Float(?:16|32|64))Array$/;

/** The methods that return a new array, instead of changing it. */
const NON_MUTATING: Record<string, string> = {sort: 'toSorted', reverse: 'toReversed', splice: 'toSpliced'};

/** Array methods whose callback gets the elements, like `items.forEach((item) => ...)`. */
const ITERATION_METHODS = new Set(['forEach', 'map', 'filter', 'find', 'findLast', 'some', 'every', 'flatMap']);

/** Methods that return an element of the collection, like `items.at(0)` or `map.get(key)`. */
const ELEMENT_METHODS = new Set(['at', 'get', 'find', 'findLast']);

/**
 * Reports code that changes the state in place, instead of creating a new state:
 *
 * ```ts
 * reduce() {
 *   this.state.items.push(item);                            // Error
 *   this.state.count = 5;                                   // Error
 *   return new State([...this.state.items, item], 5);       // OK
 * }
 * ```
 *
 * Checks `this.state` (and `this.initialState`) in actions, the state parameter of the
 * functions returned by async reducers, of the selectors of `useSelect`, `useSelector` and `useObject`, of the
 * conditions of `waitCondition`, `dispatchWhen` and `useDispatchWhen`, and of the function of
 * `UpdateStateAction`, and the state from `useAllState`. Reports assignments (`=`, `+=`,
 * `++`, `delete`), `Object.assign`, and mutating methods of built-in types.
 *
 * Without type information, only the paths that start at the state are checked, like
 * `this.state.items.push(x)`, and the methods of maps and sets are not checked (since state
 * classes often have methods called `add` or `set` that return a new state). With type
 * information, it also follows variables, like `const items = this.state.items`, and only
 * reports known mutators for the receiver's type.
 *
 * Also checks `this` in instance methods, accessors and function fields of automatically
 * detected or `@stateClass` state classes. Arrow callbacks retain the instance's `this`;
 * nested regular functions and other objects' methods do not. Constructors are excluded
 * so fields can be initialized. Static methods and unrelated classes are excluded.
 * New local objects can be changed. This rule does not prove purity or require every
 * method to return a new instance: queries and unchanged `this` returns are allowed.
 */
export default createRule({
  name: 'no-state-mutation',
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow changing the state in place. Create a new state instead.',
    },
    hasSuggestions: true,
    schema: [],
    messages: {
      assignment:
        'This changes the state in place. Kiss compares states by identity, so the components don\'t re-render, ' +
        'and the change isn\'t persisted. Create a new state instead.',
      method:
        '`{{method}}` changes the state in place. Kiss compares states by identity, so the components don\'t ' +
        're-render, and the change isn\'t persisted. Create a new state instead{{hint}}.',
      useNonMutating: 'Use `{{method}}`, which returns a new array.',
    },
  },
  defaultOptions: [],
  create(context) {
    const typeInfo = getTypeInfo(context);
    const analysis = new StateAnalysis(context, typeInfo);

    const checkTarget = (target: TSESTree.Node, node: TSESTree.Node) => {
      const member = unwrapExpression(target);
      if (member.type !== AST_NODE_TYPES.MemberExpression) return;
      if (!analysis.isState(member.object)) return;
      context.report({node, messageId: 'assignment'});
    };

    return {
      AssignmentExpression(node) {
        checkTarget(node.left, node.left);
      },
      UpdateExpression(node) {
        checkTarget(node.argument, node);
      },
      UnaryExpression(node) {
        if (node.operator === 'delete') checkTarget(node.argument, node);
      },
      CallExpression(node) {
        const callee = unwrapExpression(node.callee);
        if (callee.type !== AST_NODE_TYPES.MemberExpression) return;
        const method = propertyName(callee);
        if (!method) return;

        // `Object.assign(this.state, ...)`
        if (method === 'assign' && callee.object.type === AST_NODE_TYPES.Identifier && callee.object.name === 'Object' &&
          isGlobal(callee.object, context)) {
          if (node.arguments[0] && analysis.isState(node.arguments[0])) {
            context.report({node, messageId: 'assignment'});
          }
          return;
        }

        if (typeInfo && callee.object.type === AST_NODE_TYPES.Identifier && callee.object.name === 'Atomics' &&
          ATOMIC_WRITES.has(method) && isGlobal(callee.object, context)) {
          const target = node.arguments[0];
          if (target && analysis.isState(target) && analysis.kindOf(target) === 'typedArray')
            context.report({node: callee, messageId: 'method', data: {method: 'Atomics.' + method, hint: ''}});
          return;
        }

        if (!MUTATOR_NAMES.has(method)) return;
        if (!analysis.isState(callee.object)) return;

        const kind = analysis.kindOf(callee.object);
        // Preserve the array checks in untyped code. Never infer a Date, Map, etc. from a method name.
        if (kind === 'other' || !MUTATORS[kind === 'unknown' ? 'array' : kind].has(method)) return;

        // `sort` and `reverse` have versions that return a new array, when the result is used.
        const alternative = kind === 'array' || kind === 'unknown' ? NON_MUTATING[method] : undefined;
        const canSuggest = !!alternative && kind === 'array' && typeInfo !== null &&
          node.parent.type !== AST_NODE_TYPES.ExpressionStatement &&
          analysis.hasProperty(callee.object, alternative) && !callee.computed;
        context.report({
          node: callee,
          messageId: 'method',
          data: {method, hint: alternative ? `, for example with \`${alternative}\`` : ''},
          suggest: canSuggest ? [{
            messageId: 'useNonMutating',
            data: {method: alternative},
            fix: (fixer) => fixer.replaceText(callee.property, alternative),
          }] : [],
        });
      },
    };
  },
});

function unwrapExpression(node: TSESTree.Node): TSESTree.Node {
  while (
    node.type === AST_NODE_TYPES.TSNonNullExpression ||
    node.type === AST_NODE_TYPES.TSAsExpression ||
    node.type === AST_NODE_TYPES.TSSatisfiesExpression ||
    node.type === AST_NODE_TYPES.TSTypeAssertion ||
    node.type === AST_NODE_TYPES.ChainExpression
    ) {
    node = node.expression;
  }
  return node;
}

function propertyName(member: TSESTree.MemberExpression): string | null {
  if (!member.computed && member.property.type === AST_NODE_TYPES.Identifier) return member.property.name;
  if (member.computed && member.property.type === AST_NODE_TYPES.Literal && typeof member.property.value === 'string') {
    return member.property.value;
  }
  return null;
}

/** The name of the function or method called: `f` in `f(...)`, `obj.f(...)` or `this.f(...)`. */
function calleeName(callee: TSESTree.Node): string | null {
  const node = unwrapExpression(callee);
  if (node.type === AST_NODE_TYPES.Identifier) return node.name;
  if (node.type === AST_NODE_TYPES.MemberExpression) return propertyName(node);
  return null;
}

function isGlobal(identifier: TSESTree.Identifier, context: Context): boolean {
  const variable = ASTUtils.findVariable(context.sourceCode.getScope(identifier), identifier.name);
  return !variable || variable.defs.length === 0;
}

/** Finds out which expressions are (or are part of) the state. */
class StateAnalysis {
  private readonly rootVariables = new Map<Variable, boolean>();
  private readonly stateFunctions = new Map<FunctionNode, boolean>();
  private readonly actionClasses = new Map<ClassNode, boolean>();

  constructor(private readonly context: Context, private readonly typeInfo: TypeInfo | null) {}

  /**
   * True if the expression is the state, or a value read from it: `this.state`, `this.state.items`,
   * `state.items[0]` (where `state` is the parameter of a selector), and so on.
   */
  isState(expression: TSESTree.Node): boolean {
    const node = unwrapExpression(expression);
    if (node.type === AST_NODE_TYPES.ThisExpression) return this.isStateThis(node);
    if (node.type === AST_NODE_TYPES.Identifier) {
      const variable = ASTUtils.findVariable(this.context.sourceCode.getScope(node), node.name);
      if (!variable || !this.isStateVariable(variable)) return false;
      // After a reassignment the parameter or local may refer to a copy. Earlier reads
      // still refer to the original state, so this check depends on the use site.
      return !variable.references.some(ref => ref.isWrite() && !ref.init && ref.identifier.range[0] < node.range[0]);
    }
    if (node.type === AST_NODE_TYPES.MemberExpression) {
      const name = propertyName(node);
      // The Kiss getters are known state roots. Other getters may return fresh objects.
      if ((name === 'state' || name === 'initialState') && node.object.type === AST_NODE_TYPES.ThisExpression &&
        this.isActionThis(node.object)) return true;
      if (name === 'state' && this.typeInfo && isKissStoreType(this.typeOf(node.object))) return true;
      if (!this.isState(node.object)) return false;
      if (this.typeInfo && node.property.type === AST_NODE_TYPES.PrivateIdentifier) {
        const {checker, services} = this.typeInfo;
        const symbol = checker.getSymbolAtLocation(services.esTreeNodeToTSNodeMap.get(node.property));
        return !!symbol && !(symbol.flags & GET_ACCESSOR);
      }
      return !this.isGetter(node.object, name);
    }
    // A view constructed over the state's buffer shares its bytes. Constructing a typed
    // array from another typed array copies the bytes instead.
    if (node.type === AST_NODE_TYPES.NewExpression && this.typeInfo) {
      const source = node.arguments[0];
      if (!source || !this.isState(source) || this.kindOf(source) !== 'buffer') return false;
      const kind = this.kindOf(node);
      return kind === 'typedArray' || kind === 'dataView';
    }
    // `this.state.items.at(0)`, `this.state.users.get(id)`, or a shared typed array view.
    if (node.type === AST_NODE_TYPES.CallExpression && this.typeInfo) {
      const callee = unwrapExpression(node.callee);
      if (callee.type !== AST_NODE_TYPES.MemberExpression) return false;
      const method = propertyName(callee);
      if (!method || !(ELEMENT_METHODS.has(method) || method === 'subarray') || !this.isState(callee.object)) return false;
      const kind = this.kindOf(callee.object);
      if (method === 'subarray') return kind === 'typedArray';
      return method === 'get' ? kind === 'map' : kind === 'array';
    }
    return false;
  }

  private isGetter(object: TSESTree.Node, name: string | null): boolean {
    if (!name) return false;
    if (this.typeInfo) {
      const type = this.typeInfo.checker.getNonNullableType(this.typeOf(object));
      const members = type.isUnion() ? type.types : [type];
      return members.some(member => ((member.getProperty(name)?.flags ?? 0) & GET_ACCESSOR) !== 0);
    }
    // Without a type checker we can still recognize getters declared on this class.
    if (object.type !== AST_NODE_TYPES.ThisExpression) return false;
    for (let current: TSESTree.Node | undefined = object.parent; current; current = current.parent) {
      if (current.type === AST_NODE_TYPES.ClassBody)
        return current.body.some(m => m.type === AST_NODE_TYPES.MethodDefinition && m.kind === 'get' &&
          !m.static && memberName(m) === name);
    }
    return false;
  }

  // A rest binding creates a new object or array. A default value or a getter can
  // also produce a copy. Stop at the binding itself, before the surrounding function.
  private mayBindCopy(name: TSESTree.Identifier): boolean {
    for (let node: TSESTree.Node = name.parent; ; node = node.parent) {
      if (node.type === AST_NODE_TYPES.RestElement || node.type === AST_NODE_TYPES.AssignmentPattern) return true;
      if (node.type === AST_NODE_TYPES.Property && node.parent.type === AST_NODE_TYPES.ObjectPattern) {
        if (this.isGetter(node.parent, memberName(node))) return true;
      } else if (node.type !== AST_NODE_TYPES.ObjectPattern && node.type !== AST_NODE_TYPES.ArrayPattern) return false;
    }
  }

  /** All non-null members of a union must agree. A user-defined Date can have a pure setTime. */
  kindOf(expression: TSESTree.Node): Kind {
    if (!this.typeInfo) return 'unknown';
    const {checker, services} = this.typeInfo;
    const type = checker.getNonNullableType(this.typeOf(expression));
    const kinds = new Set((type.isUnion() ? type.types : [type]).map((member): Kind => {
      if (checker.isArrayType(member) || checker.isTupleType(member)) return 'array';
      const symbol = member.getSymbol();
      const name = symbol?.getName();
      if (!name || !symbol?.getDeclarations()?.some(d => {
        const file = d.getSourceFile();
        return services.program.isSourceFileDefaultLibrary(file) ||
          (name === 'URLSearchParams' && /[/\\]@types[/\\]node[/\\]url\.d\.ts$/.test(file.fileName));
      })) return 'other';
      switch (name) {
        case 'Map': case 'ReadonlyMap': case 'WeakMap': return 'map';
        case 'Set': case 'ReadonlySet': case 'WeakSet': return 'set';
        case 'Date': return 'date';
        case 'URLSearchParams': return 'params';
        case 'ArrayBuffer': case 'SharedArrayBuffer': return 'buffer';
        case 'DataView': return 'dataView';
        default: return TYPED_ARRAY.test(name) ? 'typedArray' : 'other';
      }
    }));
    return kinds.size === 1 ? [...kinds][0] : 'other';
  }

  hasProperty(expression: TSESTree.Node, name: string): boolean {
    return !!this.typeInfo?.checker.getNonNullableType(this.typeOf(expression)).getProperty(name);
  }

  private typeOf(node: TSESTree.Node): ts.Type {
    const {checker, services} = this.typeInfo!;
    return checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node));
  }

  /** Resolves lexical `this` without treating another object's methods as state methods. */
  private isStateThis(thisNode: TSESTree.ThisExpression): boolean {
    for (let current: TSESTree.Node | undefined = thisNode.parent; current; current = current.parent) {
      if (current.type === AST_NODE_TYPES.ArrowFunctionExpression) continue;
      if (current.type === AST_NODE_TYPES.FunctionExpression) {
        const member: TSESTree.Node = current.parent;
        if (member.type === AST_NODE_TYPES.MethodDefinition && member.value === current) {
          return !member.static && member.kind !== 'constructor' &&
            isStateClass(member.parent.parent, this.context, this.typeInfo);
        }
        if (member.type !== AST_NODE_TYPES.PropertyDefinition || member.value !== current) return false;
      }
      if (current.type === AST_NODE_TYPES.PropertyDefinition) {
        return !current.static && isStateClass(current.parent.parent, this.context, this.typeInfo);
      }
      if (current.type === AST_NODE_TYPES.FunctionDeclaration || current.type === AST_NODE_TYPES.ClassBody ||
        current.type === AST_NODE_TYPES.StaticBlock || current.type === AST_NODE_TYPES.Program) return false;
    }
    return false;
  }

  /** True if `this` is the instance of a Kiss action (in a method or property of the action class). */
  private isActionThis(thisNode: TSESTree.ThisExpression): boolean {
    for (let current: TSESTree.Node | undefined = thisNode.parent; current; current = current.parent) {
      if (current.type === AST_NODE_TYPES.ArrowFunctionExpression) continue;
      if (current.type === AST_NODE_TYPES.FunctionExpression) {
        const method = current.parent;
        if (method?.type === AST_NODE_TYPES.Property && method.parent.type === AST_NODE_TYPES.ObjectExpression)
          return isFunctionActionDefinition(method.parent, this.context, this.typeInfo);
        if (method?.type !== AST_NODE_TYPES.MethodDefinition || method.static || method.value !== current) return false;
        return this.isActionClass(method.parent.parent);
      }
      if (current.type === AST_NODE_TYPES.PropertyDefinition) {
        return !current.static && this.isActionClass(current.parent.parent);
      }
      if (current.type === AST_NODE_TYPES.FunctionDeclaration || current.type === AST_NODE_TYPES.ClassBody ||
        current.type === AST_NODE_TYPES.StaticBlock || current.type === AST_NODE_TYPES.Program) return false;
    }
    return false;
  }

  private isActionClass(classNode: ClassNode): boolean {
    let result = this.actionClasses.get(classNode);
    if (result === undefined) {
      result = isKissActionClass(classNode, this.typeInfo);
      this.actionClasses.set(classNode, result);
    }
    return result;
  }

  /** True if the variable holds the state, or a value read from it. */
  private isStateVariable(variable: Variable): boolean {
    const cached = this.rootVariables.get(variable);
    if (cached !== undefined) return cached;
    this.rootVariables.set(variable, false); // Avoids loops.
    const result = this.computeIsStateVariable(variable);
    this.rootVariables.set(variable, result);
    return result;
  }

  private computeIsStateVariable(variable: Variable): boolean {
    const def = variable.defs[0];
    if (!def || variable.defs.length > 1 || def.name.type !== AST_NODE_TYPES.Identifier ||
      this.mayBindCopy(def.name)) return false;

    // The first parameter of a function that gets the state, like `(state: State) => state.items`.
    if (def.type === 'Parameter') {
      const fn = def.node as FunctionNode;
      if (!isFunction(fn) || fn.params.length === 0) return false;
      const index = fn.params.findIndex(p => def.name.range[0] >= p.range[0] && def.name.range[1] <= p.range[1]);
      if (index === 0) return this.isStateFunction(fn);
      return this.isIterationParameter(fn, index);
    }

    if (def.type !== 'Variable' || def.node.type !== AST_NODE_TYPES.VariableDeclarator) return false;
    const declarator = def.node;
    const declaration = declarator.parent as TSESTree.VariableDeclaration;

    // `for (const item of this.state.items)`, with type information.
    if (declaration.parent?.type === AST_NODE_TYPES.ForOfStatement && declaration.parent.left === declaration) {
      const source = declaration.parent.right;
      if (!this.typeInfo || !this.isState(source)) return false;
      const kind = this.kindOf(source);
      // Map iteration creates a fresh [key, value] pair. Its elements can belong to the state.
      return kind === 'array' || kind === 'set' || (kind === 'map' && declarator.id.type === AST_NODE_TYPES.ArrayPattern);
    }
    if (!declarator.init) return false;
    const init = unwrapExpression(declarator.init);
    const isWholeValue = declarator.id.type === AST_NODE_TYPES.Identifier;

    // `const state = useAllState()`, and `const items = useSelect((state: State) => state.items)`.
    if (init.type === AST_NODE_TYPES.CallExpression && isWholeValue) {
      const hook = kissImportName(init.callee, this.context);
      if (hook === 'useAllState') return true;
      if (hook === 'useSelect' || hook === 'useSelector') {
        const selector = init.arguments[0];
        if (!selector || !isFunction(selector)) return false;
        const returned = returnedExpressions(selector);
        return returned.length > 0 && returned.every((expression) => this.isState(expression));
      }
    }

    // `const items = this.state.items`, or `const { items } = this.state`, with type information.
    return !!this.typeInfo && this.isState(init);
  }

  // Map.forEach passes value, key and map. Set.forEach passes the element twice and
  // the set. Array callbacks pass an index as the second argument, not a state value.
  private isIterationParameter(fn: FunctionNode, index: number): boolean {
    const call = fn.parent;
    if (!this.typeInfo || index < 0 || index > 2 || call?.type !== AST_NODE_TYPES.CallExpression ||
      call.arguments[0] !== fn) return false;
    const callee = unwrapExpression(call.callee);
    if (callee.type !== AST_NODE_TYPES.MemberExpression) return false;
    const method = propertyName(callee);
    if (!method || !ITERATION_METHODS.has(method) || !this.isState(callee.object)) return false;
    const kind = this.kindOf(callee.object);
    if (kind === 'array') return index !== 1;
    return method === 'forEach' && (kind === 'map' || kind === 'set');
  }

  /** True if the function gets the state as its first parameter. */
  private isStateFunction(fn: FunctionNode): boolean {
    let result = this.stateFunctions.get(fn);
    if (result === undefined) {
      result = this.computeIsStateFunction(fn);
      this.stateFunctions.set(fn, result);
    }
    return result;
  }

  private computeIsStateFunction(fn: FunctionNode): boolean {
    const parent = fn.parent;
    if (!parent) return false;

    if (parent.type === AST_NODE_TYPES.CallExpression) {
      const index = parent.arguments.indexOf(fn as TSESTree.CallExpressionArgument);
      if (index < 0) return false;
      const kissName = kissImportName(parent.callee, this.context);
      if ((kissName === 'useSelect' || kissName === 'useSelector' || kissName === 'useObject') && index === 0) return true;
      const name = calleeName(parent.callee);
      if (index === 1 && this.isUseDispatchWhenResult(parent.callee)) return true;
      if ((name === 'waitCondition' && index === 0) || (name === 'dispatchWhen' && index === 1)) {
        const callee = unwrapExpression(parent.callee);
        if (callee.type !== AST_NODE_TYPES.MemberExpression) return false;
        const receiver = callee.object;
        if (receiver.type === AST_NODE_TYPES.ThisExpression) return this.isActionThis(receiver);
        return this.typeInfo ? isKissStoreType(this.typeOf(receiver)) :
          receiver.type === AST_NODE_TYPES.Identifier && receiver.name === 'store';
      }

      return this.isIterationParameter(fn, 0);
    }

    // `new UpdateStateAction((state: State) => ...)`
    if (parent.type === AST_NODE_TYPES.NewExpression) {
      return parent.arguments[0] === fn && kissImportName(parent.callee, this.context) === 'UpdateStateAction';
    }

    // The function returned by an async `reduce`.
    if (fn.type === AST_NODE_TYPES.ArrowFunctionExpression) {
      for (let current: TSESTree.Node | undefined = parent; current; current = current.parent) {
        if (current.type === AST_NODE_TYPES.Property && current.parent.type === AST_NODE_TYPES.ObjectExpression)
          return !!asyncReducerOf(current.parent, this.context, this.typeInfo)?.returnedFunctions.includes(fn);
        if (current.type === AST_NODE_TYPES.MethodDefinition) {
          const classNode = current.parent.parent;
          return !!asyncReducerOf(classNode, this.context, this.typeInfo)?.returnedFunctions.includes(fn);
        }
        if (current.type === AST_NODE_TYPES.ClassBody || current.type === AST_NODE_TYPES.Program) return false;
      }
    }
    return false;
  }

  // `dispatchWhen(...)`, where `const dispatchWhen = useDispatchWhen()`.
  private isUseDispatchWhenResult(callee: TSESTree.Node): boolean {
    const node = unwrapExpression(callee);
    if (node.type !== AST_NODE_TYPES.Identifier) return false;
    const def = ASTUtils.findVariable(this.context.sourceCode.getScope(node), node.name)?.defs[0];
    if (def?.type !== 'Variable' || def.node.type !== AST_NODE_TYPES.VariableDeclarator || !def.node.init) return false;
    const init = unwrapExpression(def.node.init);
    return init.type === AST_NODE_TYPES.CallExpression && kissImportName(init.callee, this.context) === 'useDispatchWhen';
  }
}
