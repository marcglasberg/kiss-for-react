import { KissAction } from './KissAction';
import { functionActionClass, isActionClass } from './ActionType';
import { StoreException } from './StoreException';

/**
 * The Kiss tools available through `this` in a function action definition.
 * Methods and getters can also access the definition's custom fields and methods.
 * `createAction` supplies this type automatically; no explicit `this` annotation is needed.
 *
 * Use `this.state` for the current state, `this.initialState` for the state when dispatch
 * started, and `this.deps`, `this.env` and `this.config` for store services and settings. Dispatch methods,
 * status queries, cancellation, resource props, and feature controls work as in a class
 * action. Lifecycle methods are called by Kiss during dispatch.
 *
 * This type describes the receiver inside the definition. The returned action has type
 * `KissAction<St>`; its protected tools and lifecycle methods are not public methods.
 */
export type ActionTools<St, Deps = unknown, Env = unknown, Config = unknown> = {
  readonly attempts: KissAction<St>['attempts'];
  reduce: KissAction<St>['reduce'];
  before: KissAction<St>['before'];
  noInternetException: KissAction<St>['noInternetException'];
  hasInternet: KissAction<St>['hasInternet'];
  /** @visibleForTesting */
  readonly internetOnOffSimulation: KissAction<St>['internetOnOffSimulation'];
  after: KissAction<St>['after'];
  wrapError: KissAction<St>['wrapError'];
  checkInternet: KissAction<St>['checkInternet'];
  log: KissAction<St>['log'];
  getLog: KissAction<St>['getLog'];
  readonly status: KissAction<St>['status'];
  dispatch: KissAction<St>['dispatch'];
  dispatchWhen: KissAction<St>['dispatchWhen'];
  dispatchAndWait: KissAction<St>['dispatchAndWait'];
  dispatchAll: KissAction<St>['dispatchAll'];
  dispatchAndWaitAll: KissAction<St>['dispatchAndWaitAll'];
  dispatchSync: KissAction<St>['dispatchSync'];
  readonly store: KissAction<St, Deps, Env, Config>['store'];
  readonly deps: Deps;
  readonly env: Env;
  readonly config: Config;
  readonly state: KissAction<St>['state'];
  setProp: KissAction<St>['setProp'];
  prop: KissAction<St>['prop'];
  readonly props: KissAction<St>['props'];
  disposeProp: KissAction<St>['disposeProp'];
  disposeProps: KissAction<St>['disposeProps'];
  readonly initialState: KissAction<St>['initialState'];
  wrapReduce: KissAction<St>['wrapReduce'];
  abortDispatch: KissAction<St>['abortDispatch'];
  abortReduce: KissAction<St>['abortReduce'];
  readonly scopeKey: KissAction<St>['scopeKey'];
  isWaiting: KissAction<St>['isWaiting'];
  isFailed: KissAction<St>['isFailed'];
  exceptionFor: KissAction<St>['exceptionFor'];
  clearExceptionFor: KissAction<St>['clearExceptionFor'];
  clearAllExceptions: KissAction<St>['clearAllExceptions'];
  nonReentrant: KissAction<St>['nonReentrant'];
  nonReentrantKeyParams: KissAction<St>['nonReentrantKeyParams'];
  computeNonReentrantKey: KissAction<St>['computeNonReentrantKey'];
  debounce: KissAction<St>['debounce'];
  debounceLockBuilder: KissAction<St>['debounceLockBuilder'];
  removeAllDebounceLocks: KissAction<St>['removeAllDebounceLocks'];
  ignoreOld: KissAction<St>['ignoreOld'];
  ignoreOldKeyParams: KissAction<St>['ignoreOldKeyParams'];
  computeIgnoreOldKey: KissAction<St>['computeIgnoreOldKey'];
  readonly isAborted: KissAction<St>['isAborted'];
  abort: KissAction<St>['abort'];
  readonly abortSignal: KissAction<St>['abortSignal'];
  throttle: KissAction<St>['throttle'];
  readonly ignoreThrottle: KissAction<St>['ignoreThrottle'];
  removeThrottleLockOnError: KissAction<St>['removeThrottleLockOnError'];
  throttleLockBuilder: KissAction<St>['throttleLockBuilder'];
  removeThrottleLock: KissAction<St>['removeThrottleLock'];
  removeAllThrottleLocks: KissAction<St>['removeAllThrottleLocks'];
  fresh: KissAction<St>['fresh'];
  readonly ignoreFresh: KissAction<St>['ignoreFresh'];
  freshKeyParams: KissAction<St>['freshKeyParams'];
  computeFreshKey: KissAction<St>['computeFreshKey'];
  removeFreshKey: KissAction<St>['removeFreshKey'];
  removeAllFreshKeys: KissAction<St>['removeAllFreshKeys'];
  sequential: KissAction<St>['sequential'];
  sequentialKeyParams: KissAction<St>['sequentialKeyParams'];
  discardQueueOnError: KissAction<St>['discardQueueOnError'];
  readonly isWaitingInSequentialQueue: KissAction<St>['isWaitingInSequentialQueue'];
  readonly wasDiscardedFromSequentialQueue: KissAction<St>['wasDiscardedFromSequentialQueue'];
  poll: KissAction<St>['poll'];
  pollInterval: KissAction<St>['pollInterval'];
  pollWaitsForRun: KissAction<St>['pollWaitsForRun'];
  pollOnlyWhenFocused: KissAction<St>['pollOnlyWhenFocused'];
  pollOnlyWhenOnline: KissAction<St>['pollOnlyWhenOnline'];
  createPollingAction: KissAction<St>['createPollingAction'];
  pollingKeyParams: KissAction<St>['pollingKeyParams'];
  computePollingKey: KissAction<St>['computePollingKey'];
  stopAllPolling: KissAction<St>['stopAllPolling'];
  retry: KissAction<St>['retry'];
  readonly ifRetryIsOn: KissAction<St>['ifRetryIsOn'];
  shouldRetry: KissAction<St>['shouldRetry'];
  unlimitedRetryCheckInternet: KissAction<St>['unlimitedRetryCheckInternet'];
  waitCondition: KissAction<St>['waitCondition'];
  /** @visibleForTesting */
  waitActionCondition: KissAction<St>['waitActionCondition'];
  waitAllActions: KissAction<St>['waitAllActions'];
  /** @visibleForTesting */
  waitActionType: KissAction<St>['waitActionType'];
  /** @visibleForTesting */
  waitAllActionTypes: KissAction<St>['waitAllActionTypes'];
  /** @visibleForTesting */
  waitAnyActionTypeFinishes: KissAction<St>['waitAnyActionTypeFinishes'];
  toString: KissAction<St>['toString'];
};

// Keep override signatures tied to KissAction so both declaration forms share one contract.
type ActionOverrides<St> = {
  /** The enclosing action factory, such as `type: Increment`. Pass the function itself. */
  type: (...args: never[]) => KissAction<St>;
  /** Required reducer. Return a new state or null; async reducers return an update callback or null. */
  reduce: KissAction<St>['reduce'];
  before?: KissAction<St>['before'];
  after?: KissAction<St>['after'];
  wrapError?: KissAction<St>['wrapError'];
  wrapReduce?: KissAction<St>['wrapReduce'];
  abortDispatch?: KissAction<St>['abortDispatch'];
  abortReduce?: KissAction<St>['abortReduce'];
  hasInternet?: KissAction<St>['hasInternet'];
  noInternetException?: KissAction<St>['noInternetException'];
  /** @visibleForTesting */
  internetOnOffSimulation?: KissAction<St>['internetOnOffSimulation'];
  scopeKey?: KissAction<St>['scopeKey'];
  nonReentrantKeyParams?: KissAction<St>['nonReentrantKeyParams'];
  computeNonReentrantKey?: KissAction<St>['computeNonReentrantKey'];
  debounceLockBuilder?: KissAction<St>['debounceLockBuilder'];
  ignoreOldKeyParams?: KissAction<St>['ignoreOldKeyParams'];
  computeIgnoreOldKey?: KissAction<St>['computeIgnoreOldKey'];
  ignoreThrottle?: KissAction<St>['ignoreThrottle'];
  throttleLockBuilder?: KissAction<St>['throttleLockBuilder'];
  ignoreFresh?: KissAction<St>['ignoreFresh'];
  freshKeyParams?: KissAction<St>['freshKeyParams'];
  computeFreshKey?: KissAction<St>['computeFreshKey'];
  sequentialKeyParams?: KissAction<St>['sequentialKeyParams'];
  discardQueueOnError?: KissAction<St>['discardQueueOnError'];
  createPollingAction?: KissAction<St>['createPollingAction'];
  pollingKeyParams?: KissAction<St>['pollingKeyParams'];
  computePollingKey?: KissAction<St>['computePollingKey'];
  shouldRetry?: KissAction<St>['shouldRetry'];
  toString?: KissAction<St>['toString'];
  nonReentrant?: KissAction<St>['nonReentrant'];
  retry?: KissAction<St>['retry'];
  checkInternet?: KissAction<St>['checkInternet'];
  unlimitedRetryCheckInternet?: KissAction<St>['unlimitedRetryCheckInternet'];
  debounce?: KissAction<St>['debounce'];
  ignoreOld?: KissAction<St>['ignoreOld'];
  throttle?: KissAction<St>['throttle'];
  removeThrottleLockOnError?: KissAction<St>['removeThrottleLockOnError'];
  fresh?: KissAction<St>['fresh'];
  sequential?: KissAction<St>['sequential'];
  poll?: KissAction<St>['poll'];
  pollInterval?: KissAction<St>['pollInterval'];
  pollWaitsForRun?: KissAction<St>['pollWaitsForRun'];
  pollOnlyWhenFocused?: KissAction<St>['pollOnlyWhenFocused'];
  pollOnlyWhenOnline?: KissAction<St>['pollOnlyWhenOnline'];
};

/**
 * The required members and optional Kiss settings accepted by `createAction`.
 * Supply `type` as the enclosing factory function and `reduce` as an ordinary function.
 * Other lifecycle methods and feature settings are optional and follow `KissAction`.
 * Optional members set to `undefined` keep their defaults.
 * Inside the definition, `this.type` refers to the factory.
 *
 * `createAction` also infers custom fields, methods, getters, and setters from the object.
 * Custom members cannot replace Kiss tools such as `state`, `dispatch`, or `status`,
 * the `constructor`, or names starting with `_`. To expose a read-only custom value,
 * use a getter with an explicit return type and no setter.
 *
 * Pass the object directly to `createAction` to get typed callback arguments and `this`.
 * See `configureActions` for examples and the required return annotations.
 */
export type ActionDefinition<St> = ActionOverrides<St> & {
  [Key in Exclude<keyof ActionTools<St>, keyof ActionOverrides<St>>]?: never;
} & { [Key in `_${string}`]?: never };

const overrides = new Set([
  'reduce',
  'before',
  'after',
  'wrapError',
  'wrapReduce',
  'abortDispatch',
  'abortReduce',
  'hasInternet',
  'noInternetException',
  'internetOnOffSimulation',
  'scopeKey',
  'nonReentrantKeyParams',
  'computeNonReentrantKey',
  'debounceLockBuilder',
  'ignoreOldKeyParams',
  'computeIgnoreOldKey',
  'ignoreThrottle',
  'throttleLockBuilder',
  'ignoreFresh',
  'freshKeyParams',
  'computeFreshKey',
  'sequentialKeyParams',
  'discardQueueOnError',
  'createPollingAction',
  'pollingKeyParams',
  'computePollingKey',
  'shouldRetry',
  'toString',
  'nonReentrant',
  'retry',
  'checkInternet',
  'unlimitedRetryCheckInternet',
  'debounce',
  'ignoreOld',
  'throttle',
  'removeThrottleLockOnError',
  'fresh',
  'sequential',
  'poll',
  'pollInterval',
  'pollWaitsForRun',
  'pollOnlyWhenFocused',
  'pollOnlyWhenOnline',
]);
const methods = new Set([
  'reduce',
  'before',
  'noInternetException',
  'hasInternet',
  'after',
  'wrapError',
  'wrapReduce',
  'abortDispatch',
  'abortReduce',
  'nonReentrantKeyParams',
  'computeNonReentrantKey',
  'debounceLockBuilder',
  'ignoreOldKeyParams',
  'computeIgnoreOldKey',
  'throttleLockBuilder',
  'freshKeyParams',
  'computeFreshKey',
  'sequentialKeyParams',
  'discardQueueOnError',
  'createPollingAction',
  'pollingKeyParams',
  'computePollingKey',
  'shouldRetry',
  'toString',
]);

/**
 * Creates a `createAction` helper for one application state type.
 * Export the helper from an application module and import it in your action files.
 * The helper does not create or register a store. Stores with the same types can share it.
 * Use `configureActions<State, Dependencies, Environment, Config>()` to type `this.deps`,
 * `this.env` and `this.config`. Class actions can specify these types on `KissAction`
 * once in a shared base class or directly in an individual class.
 *
 * ```ts
 * import { configureActions, createStore } from 'kiss-for-react';
 *
 * type State = { count: number };
 * export const createAction = configureActions<State>();
 *
 * export const Increment = (amount: number) => createAction({
 *   type: Increment,
 *   amount,
 *
 *   total() {
 *     return this.state.count + this.amount;
 *   },
 *
 *   get doubled(): number {
 *     return this.amount * 2;
 *   },
 *
 *   reduce(): State {
 *     return { ...this.state, count: this.total() };
 *   },
 * });
 *
 * const store = createStore<State>({ initialState: { count: 0 } });
 * store.dispatch(Increment(3));
 * ```
 *
 * Each helper call creates a fresh `KissAction<St>` instance. `type` and `reduce` are
 * required. `type` must be the enclosing factory function. Other lifecycle methods and
 * feature settings are optional. Class and function actions can run in the same store,
 * with the same lifecycle, error handling, cancellation, and execution features.
 * Creating an action does not run its lifecycle methods; dispatch the instance to run it.
 *
 * Define the helper and factories at module scope. Recreating a factory during a React
 * render changes its action identity. Defining the state type, helper, and factory
 * together inside another function can also cause circular TypeScript inference errors.
 * Factories may be exported from separate files or grouped in one file.
 *
 * **Parameters and `this`**
 *
 * Factory parameters are available in every method through the enclosing function.
 * Add a parameter to the object, such as `amount,`, to also access it as `this.amount`.
 * Local variables inside the factory belong to that invocation and persist across retries.
 * Objects shared between invocations remain shared; `createAction` does not clone them.
 *
 * Ordinary methods and getters receive the action instance as `this`, including custom
 * helpers called with `this.myMethod()`. No manual binding is needed for those calls.
 * An arrow supplied as an object property captures the surrounding `this`; use an ordinary
 * method when you need the action. Nested arrows can use that method's `this`. Passing an
 * extracted method to another API can lose its receiver, just as with class methods.
 *
 * Getters run when read, not when the action is created. `this.state` reads the current
 * state, including after an await; `this.initialState` keeps the dispatch-time state.
 * Use `this.deps` and `this.config` for dependencies and configuration and the usual `this.dispatch...`
 * methods to dispatch other actions. Callbacks do not receive a store parameter.
 *
 * **TypeScript returns**
 *
 * With the configured helper, let TypeScript infer the factory's `KissAction<St>` return.
 * Custom members are checked inside the definition; they are not exposed by that return
 * type. Lifecycle methods remain protected on the returned instance.
 *
 * Annotate these definition members to preserve custom-member inference:
 * - Synchronous `reduce`: `State`, `State | null`, or `null`.
 * - Asynchronous `reduce`: `AsyncReducer<State>` or `Promise<null>`.
 * - Every getter, including `scopeKey`, with its value type.
 * - `abortReduce` and `shouldRetry`: `boolean`.
 * - `createPollingAction`: `KissAction<State>`.
 *
 * Other overridden callbacks need an annotation when their return depends on `this`.
 * For example, use `before(): Promise<void>` when returning `this.prepare()` and that
 * helper returns a promise. Ordinary custom helpers can infer their returns. Setter
 * parameters can infer their type from an annotated getter. Callback parameters keep
 * their Kiss types; for example, `shouldRetry(error, attempt)` receives `unknown` and
 * `number`. Do not use `any` in place of a concrete return type: an unannotated getter
 * can otherwise lose its getter and setter types even with strict checking enabled.
 * The Kiss ESLint rule `function-action-return-types` warns about these annotations.
 *
 * **Lifecycle and identity**
 *
 * A synchronous reducer returns the new state or `null`. An asynchronous reducer returns
 * a function that receives the current state, or `null`; it cannot return a state object
 * directly. Import `AsyncReducer` from Kiss for the async return annotation:
 *
 * ```ts
 * import type { AsyncReducer } from 'kiss-for-react';
 *
 * const AddLater = (amount: number) => createAction({
 *   type: AddLater,
 *   async reduce(): AsyncReducer<State> {
 *     await Promise.resolve();
 *     return state => ({ ...state, count: state.count + amount });
 *   },
 * });
 * ```
 *
 * `before`, `after`, `wrapError`, and other overrides use the same signatures as class
 * actions. `after` must remain synchronous. For polling, `createPollingAction` must
 * return a fresh action, normally with `poll: Poll.once`.
 *
 * Dispatch an instance with `store.dispatch(Increment(3))`. Call the factory again for
 * another dispatch; one instance cannot be dispatched twice. Pass the factory itself
 * to status, cancellation, wait, hook, and mock APIs, for example
 * `store.isWaiting(Increment)` or `store.mocks.add(Increment, action => null)`.
 * These APIs accept mixed lists of factories and class types. A factory can be queried
 * before its first call; the query does not run the factory.
 *
 * Factory identity is the function reference, not its name. `scopeKey` selects a status
 * group within that action type; execution features use their own key methods. Imported
 * aliases identify the same factory. Instances satisfy `instanceof KissAction`; do not
 * use `instanceof` with an arrow factory. Mock callbacks receive `KissAction<St>`, so use
 * a public property such as `scopeKey` when the mock needs a parameter-based identity.
 *
 * The default description uses the factory name, such as `Increment()`, without arguments
 * or custom getter values. Minification can change that name. Use `this.log` or override
 * `toString(): string` to include values in diagnostics.
 *
 * Function actions do not extend an application base class and cannot call its methods
 * with `super`. Share application logic through ordinary functions. `OptimisticCommand`,
 * `OptimisticSync`, `OptimisticSyncWithPush`, `ServerPush`, and `LoadPages` use classes.
 * For server code, this helper is also exported from `kiss-for-react/server`.
 *
 * @see createAction for the direct creator without an application configuration module.
 * @see KissAction for lifecycle methods, action tools, and feature settings.
 */
export function configureActions<St, Deps = unknown, Env = unknown, Config = unknown>(): <Members>(
  definition: Members & ActionDefinition<St> & ThisType<Members & ActionTools<St, Deps, Env, Config>>,
) => KissAction<St, Deps, Env, Config> {
  return definition => buildAction<St, Deps, Env, Config>(definition);
}

/**
 * Creates a function action without an application-level configured helper.
 * Import `createAction` directly from Kiss and annotate the enclosing factory return
 * as `KissAction<State>`. That annotation supplies the state type. Custom fields and
 * methods are inferred from the object; do not supply type arguments to `createAction`.
 *
 * ```ts
 * import { createAction, createStore, type KissAction } from 'kiss-for-react';
 *
 * type State = { count: number };
 *
 * export const Increment = (amount: number): KissAction<State> => createAction({
 *   type: Increment,
 *   amount,
 *   total() { return this.state.count + this.amount; },
 *   reduce(): State { return { ...this.state, count: this.total() }; },
 * });
 *
 * const store = createStore<State>({ initialState: { count: 0 } });
 * store.dispatch(Increment(3));
 * ```
 *
 * `type` must be the enclosing factory function, and `reduce` is required. Each call
 * returns a fresh `KissAction<State>`. Ordinary methods receive that action as `this`.
 * Parameters are available through closures; include them as object fields to also use
 * `this.parameter`. Custom members are checked inside the definition, but the returned
 * `KissAction<State>` type does not expose them as public members.
 *
 * Annotate reducer and getter returns, `abortReduce` and `shouldRetry` as `boolean`, and
 * `createPollingAction` as `KissAction<State>`. Other overridden callbacks need a return
 * annotation when their result depends on `this`. Async reducers use `AsyncReducer<State>`
 * or `Promise<null>` and return an update callback or `null`. `after` stays synchronous.
 *
 * The direct creator and a helper from `configureActions<State>()` have the same lifecycle,
 * instance behavior, and factory identity. Both can be used with class actions in one
 * store. To configure the state type once and infer factory returns, use `configureActions`.
 * The direct creator is also exported from `kiss-for-react/server`.
 *
 * @throws StoreException if required members are missing or invalid, a callback is supplied
 * as an accessor, or the definition replaces a reserved action member.
 * @see configureActions for method binding, return annotations, dispatch, queries, and mocks.
 */
export function createAction<St, Members, Deps = unknown, Env = unknown, Config = unknown>(
  definition: Members & ActionDefinition<St> & ThisType<Members & ActionTools<St, Deps, Env, Config>>,
): KissAction<St, Deps, Env, Config> {
  return buildAction<St, Deps, Env, Config>(definition);
}

function buildAction<St, Deps, Env, Config>(definition: ActionDefinition<St>): KissAction<St, Deps, Env, Config> {
  if (definition === null || typeof definition !== 'object')
    throw new StoreException('createAction requires an object definition.');
  // Inspect and copy descriptors without reading getters or binding methods to the definition.
  const descriptors = Object.getOwnPropertyDescriptors(definition);
  const factory = descriptors.type?.value;
  const name = typeof factory === 'function' ? factory.name || 'FunctionAction' : 'createAction';
  const invalid = (key: PropertyKey, reason: string): never => {
    throw new StoreException(name + ': invalid ' + String(key) + '. ' + reason);
  };
  if (!descriptors.type || typeof factory !== 'function' || isActionClass(factory))
    return invalid('type', 'Supply the action factory as an ordinary function value.');
  if (!descriptors.reduce || typeof descriptors.reduce.value !== 'function')
    invalid('reduce', 'Supply a reducer as an ordinary function value.');

  const members: [PropertyKey, PropertyDescriptor][] = [];
  for (const key of Reflect.ownKeys(descriptors)) {
    if (key === 'type') continue;
    const descriptor = Object.getOwnPropertyDescriptor(definition, key)!;
    const supported = typeof key === 'string' && overrides.has(key);
    if (!supported && (key in KissAction.prototype || typeof key === 'string' && key.startsWith('_')))
      invalid(key, 'Action tools and internal members cannot be replaced.');
    if (supported && 'value' in descriptor && descriptor.value === undefined) continue;
    if (typeof key === 'string' && methods.has(key) && typeof descriptor.value !== 'function')
      invalid(key, 'Supply an ordinary function value.');
    members.push([key, descriptor]);
  }
  const Constructor = functionActionClass(factory);
  const action = new Constructor<St, Deps, Env, Config>();
  // Members includes `type` in the contextual receiver. Keep that reference usable,
  // but omit construction metadata from payload enumeration and descriptions.
  Object.defineProperty(action, 'type', { ...descriptors.type, enumerable: false });
  // Per-call closures belong to this instance, never to the shared class prototype.
  for (const [key, descriptor] of members) Object.defineProperty(action, key, descriptor);
  return action;
}
