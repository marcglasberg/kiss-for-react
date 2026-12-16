# Changelog

## 1.4.0

* New rule `copy-missing-constructor-argument` (warning by default) reports when
  a state class's `copy` or `copyWith` method omits an optional or defaulted
  constructor parameter property. The copy can lose the field's current value.

* New opt-in rule `no-fetch-in-component-or-hook` reports `fetch` and Axios
  requests in React components and custom hooks, including effects and event
  handlers. Move the request to a Kiss action or a service the action calls.

* With TypeScript type information, `no-state-mutation` now detects changes to
  `Date`, `URLSearchParams`, typed arrays, `DataView` and buffers, including
  writes through shared views and `Atomics`. It also checks `Map.getOrInsert`,
  `Map.getOrInsertComputed` and more callback parameters when iterating over
  arrays, maps and sets.

* `no-state-mutation` now avoids false positives for getters that return copies,
  rest and default bindings, reassigned variables and unrelated methods named
  `waitCondition` or `dispatchWhen`.

## 1.3.3

* `missing-state-class` now also warns when a class has `@stateClass` or
  `@stateClass('Name')` but is outside the detected store and action state.

## 1.3.2

* The state class rules now recognize both `@stateClass` and `@stateClass('TodoItem')`.

* New opt-in rule `missing-type-name` checks each state class for a stable name
  for `ClassPersistor`. It accepts a static `typeName` or a name in `@stateClass`
  and warns if the two names differ.

* `event-not-spent-initially` checks the initial state passed to `store.reset()`.
  The rule ignores unrelated methods named `reset`.

* `wait-condition-without-timeout` explains how resetting or shutting down the store
  affects pending waits and conditional dispatches.

* Added `function-action-return-types` (warning): return annotations on function-action
  reducers, getters, `abortReduce`, `shouldRetry`, and `createPollingAction`. Class actions
  are excluded. No speculative type annotations are inserted.
  Factory returns are inferred with configured creators (redundant annotations warn)
  and explicitly annotated with the direct `createAction` export (missing annotations warn).
  Other overridden callbacks warn when their returned value depends on `this`.
  Kiss also reports annotations hiding types with `any` and, with type information,
  indirect circular inference in function factories.

* Added `function-action-definition` (error): wrong factory identity and lexical `this`
  in arrow callbacks. Shared action analysis follows configured creators and factories,
  including application configuration imports when type information is available.

## 1.3.1

* `no-state-mutation` (error by default) now checks `this` in state instance methods,
  accessors and function fields, including nested fields and, with type information,
  aliases and collection operations. Constructors and static members are excluded.
  New local objects, queries and returning unchanged `this` remain allowed.
* New `state-methods-must-be-sync` rule (warning by default): reports asynchronous state
  instance methods and function fields. With type information, also detects promise and
  thenable returns, including getters and unions. Static members are excluded.
* Both checks use automatic state class detection and the optional `@stateClass` decorator.
  Neither check claims full purity or requires every method to return a new instance.
* Added decorator configuration examples for modern and legacy TypeScript compilation.
* New opt-in rule `missing-state-class` (off by default): requires the optional
  `@stateClass` decorator from Kiss on detected state classes, including nested classes
  and base classes. Explicit annotations help readers, AI agents, and other lint tools
  recognize state classes in their own files.
* State class rules also recognize `@stateClass` classes before a store uses them,
  including aliases and namespace imports. Automatic state class identification remains
  available without annotations. Type information enables detection across files.

## 1.1.0

* New rule `conditional-status-hook` (error): reports `useIsWaiting`, `useIsFailed` and
  `useExceptionFor` called after `||`, `&&` or `??`, or in a branch of `? :`, which breaks
  React's rules of hooks. Its automatic fix replaces `useIsWaiting(LoadUser) ||
  useIsWaiting(LoadPosts)` with `useIsWaiting([LoadUser, LoadPosts])`. The fixed code needs
  Kiss 2.0.6, where the status hooks accept an array of action types.
* For Kiss 2.0.6, where `isWaiting` and `useIsWaiting` also accept an array of
  action types: `wait-fail-never-matches` now reports each sync action inside the array, like
  `useIsWaiting([LoadUser, Increment])`, since a sync action never makes the result true.
* For Kiss 2.0.5, where the store checks the internet of `checkInternet` before it calls
  `before()`, so `before()` doesn't need to call `super.before()`:
  * `missing-super-in-override` no longer reports a `before()` without `super.before()`, nor a
    `checkInternet` that inherits such a `before()`. Its quick fix, which added
    `await super.before()`, was removed. The rule still reports the other overrides.
  * `dispatch-sync-async-action`, `expect-without-waiting`, `wait-fail-never-matches` and
    `reduce-without-await` now know that an action that sets `checkInternet` is async, even if
    it overrides `before()` with a sync method.

## 1.0.1

* Fixed the link to the Kiss docs in the README.

## 1.0.0

* First version, for Kiss 2.0.0, with 57 rules:

  * Components and hooks: `no-new-object-in-use-select`, `new-values-in-use-object`, `avoid-use-all-state`, `store-in-selector`, `dispatch-in-render`, `store-state-in-render`, `then-on-dispatch-and-wait`.
  * Reducers: `stale-state-after-await`, `prefer-state-parameter`, `no-state-mutation`, `reduce-without-await`, `prefer-return-null`.
  * Action methods and features: `async-after`, `after-throws`, `missing-super-in-override`, `lifecycle-method-call`, `retry-requires-async-reduce`, `retry-without-non-reentrant`, `async-feature-in-sync-action`, `incompatible-action-features`, `polling-with-caveat`, `polling-action-restarts-polling`, `server-push-associated-action`, `extend-base-action`, `dependencies-cast-in-action`, `avoid-abort-dispatch` (opt-in), `avoid-wrap-reduce` (opt-in), `missing-key-params` (opt-in).
  * Dispatching and waiting: `dispatch-sync-async-action`, `dispatch-same-action-twice`, `dispatch-before-store-ready`, `dispatch-in-effect`, `dispatch-and-wait-unlimited-retries`, `sequential-deadlock`, `wait-fail-never-matches`, `wait-condition-without-timeout`.
  * State classes: `state-class-must-be-immutable`, `prefer-readonly-collections`, `non-state-object-in-state`, `copy-missing-field`, `event-name-suffix`, `event-not-spent-initially`, `missing-initial-state` (opt-in), `route-in-state` (opt-in).
  * Errors: `user-exception-outside-action`, `user-exception-without-cause`, `throw-in-error-observer`, `error-observer-without-environment` (opt-in).
  * Tests and debugging: `expect-without-waiting`, `testing-feature-in-production`, `action-status-details-in-production`, `debug-observer-in-release`.
  * Naming: `action-name-ends-with-action` (opt-in), `action-name-ends-with-underscore-action` (opt-in), `action-name-without-action` (opt-in), `action-file-name-ends-with-action` (opt-in), `action-file-name-starts-with-action` (opt-in).

* The rules know the `LoadPages` base action:
  `incompatible-action-features` reports a `LoadPages` with `nonReentrant` or `ignoreOld`;
  `missing-super-in-override` reports a `reduce` or `scopeKey` override in a `LoadPages`,
  an `abortDispatch` that doesn't call `super.abortDispatch()`, and an `ignoreFresh` or
  `ignoreThrottle` getter that doesn't read the `super` value; `missing-key-params` warns
  about a `LoadPages` with fields that doesn't override `pagesKeyParams`;
  `lifecycle-method-call` reports calls to its methods; `retry-without-non-reentrant` doesn't
  report it; and the naming rules check it as a concrete action, even without type
  information.
