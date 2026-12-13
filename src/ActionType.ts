import { KissAction } from './KissAction';

/**
 * An action class or function factory, used to identify an action type in status,
 * cancellation, wait, hook, and mock APIs. Pass the reference, such as `Increment`,
 * rather than an instance such as `Increment(3)` or `new Increment(3)`.
 * Different factories with the same name identify different action types.
 */
export type ActionType<Action> =
  | (new (...args: never[]) => Action)
  | ((...args: never[]) => Action);

/**
 * An action class or function factory, also allowing abstract action classes.
 * Waiting, cancellation, and Suspense APIs accept abstract classes and match their
 * subclass instances. A factory identifies the actions created with that factory as `type`.
 */
export type AbstractActionType<Action> =
  | (abstract new (...args: never[]) => Action)
  | ((...args: never[]) => Action);

type FunctionActionClass = new <St, Deps, Env, Config>() => KissAction<St, Deps, Env, Config>;
const factories = new WeakMap<object, FunctionActionClass>();

// Cache class identity per factory. Queries can create this identity before any instance
// exists, without calling the factory. The registry holds no stores or execution data.
export function functionActionClass(factory: (...args: never[]) => unknown): FunctionActionClass {
  let constructor = factories.get(factory);
  if (!constructor) {
    // Define lazily: KissAction also imports the resolver for its wait methods.
    class FunctionAction<St, Deps, Env, Config> extends KissAction<St, Deps, Env, Config> {
      protected reduce(): null { return null; }
      toString(): string { return `${this.constructor.name}()`; }
    }
    Object.defineProperty(FunctionAction, 'name', { value: factory.name || 'FunctionAction' });
    constructor = FunctionAction;
    factories.set(factory, constructor);
  }
  return constructor;
}

export function isActionClass<Action>(type: AbstractActionType<Action>):
  type is abstract new (...args: never[]) => Action {
  if (type === KissAction || type.prototype instanceof KissAction) return true;
  if (factories.has(type) || Object.prototype.hasOwnProperty.call(type, 'prototype')) return false;
  // A bound class has no own prototype, but remains constructible and keeps the
  // original instanceof behavior. Test only newTarget; never run the action or factory.
  try {
    Reflect.construct(Object, [], type);
    return true;
  } catch {
    return false;
  }
}

export function resolveActionType<St>(type: ActionType<KissAction<St>>): new (...args: never[]) => KissAction<St>;
export function resolveActionType<St>(type: AbstractActionType<KissAction<St>>): abstract new (...args: never[]) => KissAction<St>;
export function resolveActionType<St>(type: AbstractActionType<KissAction<St>>): abstract new (...args: never[]) => KissAction<St> {
  return isActionClass(type) ? type : functionActionClass(type);
}

export function resolveActionTypes<St>(
  types: ActionType<KissAction<St>> | readonly ActionType<KissAction<St>>[],
): readonly (new (...args: never[]) => KissAction<St>)[];
export function resolveActionTypes<St>(
  types: AbstractActionType<KissAction<St>> | readonly AbstractActionType<KissAction<St>>[],
): readonly (abstract new (...args: never[]) => KissAction<St>)[];
export function resolveActionTypes<St>(
  types: AbstractActionType<KissAction<St>> | readonly AbstractActionType<KissAction<St>>[],
): readonly (abstract new (...args: never[]) => KissAction<St>)[] {
  return typeof types === 'function' ? [resolveActionType(types)] : types.map(type => resolveActionType(type));
}
