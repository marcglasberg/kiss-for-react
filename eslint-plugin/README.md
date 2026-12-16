# eslint-plugin-kiss-for-react

This is an ESLint plugin for [Kiss](https://www.npmjs.com/package/kiss-for-react)
([kissforreact.org](https://kissforreact.org)).
It checks for mistakes that compile fine but are wrong at runtime, and for style issues.
See also the [Install the linter](https://kissforreact.org/react/intro#linter) section of the Kiss docs.

* Meant primarily for **AI agents**, like **Claude Code** and **Codex**
* Shows lint errors as you type in the IDE: VS Code, WebStorm, and any editor with ESLint support
* Quick fixes (for example, the lightbulb in VS Code, or ALT+Enter in WebStorm)

## How to install

Ask your AI agent:

*"Install the eslint-plugin-kiss-for-react package from npm,
following all the steps in its README."*

## AI agents and the command line

Any ESLint command shows the plugin's errors:

| Command                       | What it does                                                  |
|-------------------------------|---------------------------------------------------------------|
| `npx eslint .`                | Shows the errors in all files                                 |
| `npx eslint <file or dir> ...` | Shows the errors in the given files and directories         |
| `npx eslint --fix <file> ...` | Applies the automatic fixes, and shows the remaining errors   |

Note `tsc` and `npm run build` don't show these errors. They only show TypeScript's own
errors, since the plugin finds mistakes that compile fine. So, AI agents must run
`npx eslint` to check their work.

Add the following to the `AGENTS.md` file at the root of your project:

```markdown
## Linting

Use the `eslint-plugin-kiss-for-react` ESLint plugin. To check for errors, run
`npx eslint <file> ...` for the files you changed, or `npx eslint .` for all files.
Fix all errors and warnings of the `kiss-for-react/...` rules. Running `tsc` is not
enough, as it doesn't show them.
```

Note Codex reads `AGENTS.md`. Claude Code reads it too, but only when the project has no
`CLAUDE.md`. So it's best to have only `AGENTS.md`. If your project has both
`AGENTS.md` and `CLAUDE.md`, add the above text to both.

## Install

Requires ESLint 9.22 or later (with the flat config, `eslint.config.js`), Node 20.19 or later,
and `kiss-for-react` 2.0.0 or later. For TypeScript files, you also need the
[`typescript-eslint`](https://typescript-eslint.io) parser, which your project probably
already has.

1. Install the package as a dev dependency:

   ```shell
   npm install --save-dev eslint-plugin-kiss-for-react
   ```

2. Add `kiss.configs.recommended` to your `eslint.config.js` (or `eslint.config.mjs`).
   For example, in a typical React project with TypeScript:

   ```js
   import { defineConfig } from 'eslint/config';
   import js from '@eslint/js';
   import tseslint from 'typescript-eslint';
   import kiss from 'eslint-plugin-kiss-for-react';

   export default defineConfig(
     js.configs.recommended,
     tseslint.configs.recommended,
     kiss.configs.recommended,
   );
   ```

   If your project has no ESLint yet, install it first:
   `npm install --save-dev eslint @eslint/js typescript-eslint`, and create the file above.

3. Turn on type information (recommended, see the next section).

4. You may need to restart the ESLint server of your IDE. In VS Code, install the
   **ESLint** extension (by Microsoft), and run **ESLint: Restart ESLint Server** from the
   command palette. In WebStorm, ESLint is built in: in **Settings | Languages & Frameworks |
   JavaScript | Code Quality Tools | ESLint**, select **Automatic ESLint configuration**.

To use a local copy of the plugin, give its path instead of a version, in your
`package.json`, and run `npm install` again:

```json
"devDependencies": {
  "eslint-plugin-kiss-for-react": "file:../kiss-for-react/eslint-plugin"
}
```

The local copy must be built: run `npm run build` in its directory.

## Type information

Almost all rules work without type information, looking only at the file being linted.
But with type information, they find more mistakes, and report fewer false ones:

* They know the classes, stores and state declared in other files. For example,
  `dispatch-sync-async-action` then finds async actions declared in other files, and the
  state class rules follow the types of state fields to find nested state classes.
  If a store uses `State`, `State` has a field of type `User[]`, and `User` has a field of
  type `Address`, the plugin identifies all three as state classes, even when each class
  is declared in a separate file. Class annotations are optional; see
  [`missing-state-class`](#missing-state-class) if you want to require them.
* They check that a class really is a Kiss action, or that an object really is a Kiss store,
  instead of guessing from the code.
* Some quick fixes can do more, like adding a parameter with its type.

The rule `non-state-object-in-state` only works with type information. Each rule's
description says when type information matters.

To turn on type information, set `languageOptions.parserOptions.projectService` to `true`.
For example, use this complete `eslint.config.mjs` in your project's root directory:

```js
import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import kiss from 'eslint-plugin-kiss-for-react';

export default defineConfig(
  js.configs.recommended,
  tseslint.configs.recommended,
  kiss.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
);
```

The TypeScript project service uses the nearest `tsconfig.json` for each TypeScript file.
Make sure that the TypeScript files you lint belong to that project. For example, if your
source files are in `src`, your existing `tsconfig.json` can include them with
`"include": ["src"]`. Keep the compiler options your project already needs.

You can keep `tseslint.configs.recommended`, as shown above. Using
`tseslint.configs.recommendedTypeChecked` also enables additional TypeScript ESLint rules,
but the Kiss rules do not require that preset.

Run `npx eslint .` to check your files. See the
[TypeScript ESLint type information guide](https://typescript-eslint.io/getting-started/typed-linting/)
for more configuration details.

Linting with type information is slower, since ESLint uses TypeScript to type-check the
files. For most projects, it's still fast enough to use all the time.

## Quick fixes

Rules can have two kinds of quick fixes:

* **Automatic fixes** don't change what the code does (or only make it better). The IDE
  offers them, and `npx eslint --fix` (and "fix on save", if your IDE has it) applies them.

* **Suggestions** change what the code does, so you must choose them yourself. The IDE
  offers them, but `npx eslint --fix` doesn't apply them.

Each rule below says which kind of fix it has.

## Turning rules on and off

Most rules are on in `kiss.configs.recommended`. The opt-in rules, marked in the
[list of rules](#rules), are off until you turn them on. To turn a rule on or off, or change
its severity, add it after the recommended config, with `'off'`, `'warn'` or `'error'`:

```js
export default defineConfig(
  // ...
  kiss.configs.recommended,
  {
    rules: {
      'kiss-for-react/prefer-state-parameter': 'off',
      'kiss-for-react/stale-state-after-await': 'warn',
      'kiss-for-react/action-name-ends-with-action': 'warn', // An opt-in rule.
    },
  },
);
```

When Kiss offers more than one style, like how to name actions, each style is a separate
opt-in rule. Turn on only one of them.

To turn a rule off only for some files, add `files`:

```js
{
  files: ['**/*.test.ts', '**/*.test.tsx'],
  rules: {
    'kiss-for-react/dispatch-sync-async-action': 'off',
  },
}
```

To ignore a single error directly in the code, add a comment on the line before it:

```ts
// eslint-disable-next-line kiss-for-react/dispatch-sync-async-action
store.dispatchSync(new LoadUser());
```

Use `/* eslint-disable kiss-for-react/<rule> */` at the top of a file to ignore a rule in
the whole file.

## Command line and CI

* `npx eslint .` reports the errors of all files, and `npx eslint <file or dir> ...` of
  some files. Both work the same way, with or without type information.

* `npx eslint --fix .` applies the automatic fixes. Suggestions are only available in the IDE.

* In CI, use `npx eslint . --max-warnings 0` to also fail on warnings.

## Rules

Most rules are on in `kiss.configs.recommended`. The ones marked opt-in are off until you
[turn them on](#turning-rules-on-and-off).

Some rules are not reported in tests, as noted in their descriptions. Tests are the files
whose names end with `.test` or `.spec` (like `user.test.ts`), and the files in `__tests__`
directories.

**Components and hooks**

- [`no-new-object-in-use-select`](#no-new-object-in-use-select) error
- [`new-values-in-use-object`](#new-values-in-use-object) warning
- [`avoid-use-all-state`](#avoid-use-all-state) warning
- [`store-in-selector`](#store-in-selector) error
- [`no-fetch-in-component-or-hook`](#no-fetch-in-component-or-hook) opt-in warning
- [`dispatch-in-render`](#dispatch-in-render) warning
- [`store-state-in-render`](#store-state-in-render) warning
- [`then-on-dispatch-and-wait`](#then-on-dispatch-and-wait) warning
- [`conditional-status-hook`](#conditional-status-hook) error

**Reducers**

- [`stale-state-after-await`](#stale-state-after-await) error
- [`prefer-state-parameter`](#prefer-state-parameter) warning
- [`no-state-mutation`](#no-state-mutation) error
- [`reduce-without-await`](#reduce-without-await) warning
- [`prefer-return-null`](#prefer-return-null) warning

**Action methods and features**

- [`prefer-class-actions`](#prefer-class-actions) warning
- [`prefer-function-actions`](#prefer-function-actions) opt-in warning
- [`function-action-return-types`](#function-action-return-types) warning
- [`function-action-definition`](#function-action-definition) error
- [`async-after`](#async-after) error
- [`after-throws`](#after-throws) warning
- [`missing-super-in-override`](#missing-super-in-override) error
- [`lifecycle-method-call`](#lifecycle-method-call) error
- [`retry-requires-async-reduce`](#retry-requires-async-reduce) error
- [`retry-without-non-reentrant`](#retry-without-non-reentrant) warning
- [`async-feature-in-sync-action`](#async-feature-in-sync-action) warning
- [`incompatible-action-features`](#incompatible-action-features) error
- [`polling-with-caveat`](#polling-with-caveat) error
- [`polling-action-restarts-polling`](#polling-action-restarts-polling) warning
- [`server-push-associated-action`](#server-push-associated-action) error
- [`extend-base-action`](#extend-base-action) warning
- [`dependencies-cast-in-action`](#dependencies-cast-in-action) warning
- [`avoid-abort-dispatch`](#avoid-abort-dispatch) opt-in warning
- [`avoid-wrap-reduce`](#avoid-wrap-reduce) opt-in warning
- [`missing-key-params`](#missing-key-params) opt-in warning

**Dispatching and waiting**

- [`dispatch-sync-async-action`](#dispatch-sync-async-action) error
- [`dispatch-same-action-twice`](#dispatch-same-action-twice) error
- [`dispatch-before-store-ready`](#dispatch-before-store-ready) error
- [`dispatch-in-effect`](#dispatch-in-effect) warning
- [`dispatch-and-wait-unlimited-retries`](#dispatch-and-wait-unlimited-retries) warning
- [`sequential-deadlock`](#sequential-deadlock) error
- [`wait-fail-never-matches`](#wait-fail-never-matches) warning
- [`wait-condition-without-timeout`](#wait-condition-without-timeout) warning

**State classes**

- [`prefer-class-state`](#prefer-class-state) warning
- [`prefer-plain-object-state`](#prefer-plain-object-state) opt-in warning
- [`missing-state-class`](#missing-state-class) opt-in warning
- [`missing-type-name`](#missing-type-name) opt-in warning
- [`state-class-must-be-immutable`](#state-class-must-be-immutable) warning
- [`state-methods-must-be-sync`](#state-methods-must-be-sync) warning
- [`prefer-readonly-collections`](#prefer-readonly-collections) warning
- [`non-state-object-in-state`](#non-state-object-in-state) warning
- [`copy-missing-field`](#copy-missing-field) warning
- [`copy-missing-constructor-argument`](#copy-missing-constructor-argument) warning
- [`event-name-suffix`](#event-name-suffix) warning
- [`event-not-spent-initially`](#event-not-spent-initially) warning
- [`missing-initial-state`](#missing-initial-state) opt-in warning
- [`route-in-state`](#route-in-state) opt-in warning

**Errors**

- [`user-exception-outside-action`](#user-exception-outside-action) warning
- [`user-exception-without-cause`](#user-exception-without-cause) warning
- [`throw-in-error-observer`](#throw-in-error-observer) warning
- [`error-observer-without-environment`](#error-observer-without-environment) opt-in warning

**Tests and debugging**

- [`expect-without-waiting`](#expect-without-waiting) warning
- [`testing-feature-in-production`](#testing-feature-in-production) warning
- [`action-status-details-in-production`](#action-status-details-in-production) warning
- [`debug-observer-in-release`](#debug-observer-in-release) warning

**Naming**

- [`action-name-ends-with-action`](#action-name-ends-with-action) opt-in warning
- [`action-name-ends-with-underscore-action`](#action-name-ends-with-underscore-action) opt-in warning
- [`action-name-without-action`](#action-name-without-action) opt-in warning
- [`action-file-name-ends-with-action`](#action-file-name-ends-with-action) opt-in warning
- [`action-file-name-starts-with-action`](#action-file-name-starts-with-action) opt-in warning

---

### no-new-object-in-use-select

An error for `useSelect` (or `useSelector`) with a selector that returns a new object or
array. This prevents unnecessary component re-renders when unrelated parts of the state
change.

```tsx
const user = useSelect((state: State) => ({ name: state.name, age: state.age })); // Error
const user = useSelect((state: State) => [state.name, state.age]);                // Error

const user = useObject((state: State) => ({ name: state.name, age: state.age })); // OK
const name = useSelect((state: State) => state.name);                             // OK
```

`useSelect` re-renders the component when the selected value changes, comparing it with
`===`. A new object is never `===` the previous one, so the component re-renders on every
state change, even when `name` and `age` didn't change. Instead, `useObject` compares the
values inside the object (or array), and re-renders only when one of them changes.

Only Kiss's `useSelect` and `useSelector` are reported: imported from `kiss-for-react`, by name
or with `import * as kiss`.

Quick fix (automatic): replace `useSelect` with `useObject`, and import it. If that was the
only use of `useSelect`, it's replaced with `useObject` in the import. Not offered when the name
`useObject` is already used for something else.

---

### new-values-in-use-object

A warning for a `useObject` whose selector creates new values inside the object, array, `Map`
or `Set` it returns, like `state.items.filter(...)`, `state.items.map(...)`,
`{ ...state.user }`, `[]`, or a function. This prevents a single new reference from triggering
a re-render when the selected values are unchanged.

```tsx
const data = useObject((state: State) => ({ done: state.items.filter((i) => i.done) })); // Warning
const data = useObject((state: State) => ({ items: state.items, filter: state.filter })); // OK
const data = useObject((state: State) => new Set([state.name, () => state.name])); // Warning
```

`useObject` compares the values inside the object by identity, so a new value makes the
component re-render on every state change, as with `useSelect`. Keep the computed values in the
state, or compute them in the component, from the selected parts.

Values that are numbers, strings or booleans are fine, like `state.items.length`, since they
are compared by value. A selector that returns a filtered array directly, like
`useObject((state: State) => state.items.filter(...))`, is fine too, since `useObject` compares
its items. Methods that strings also have, like `slice` and `concat`, are only reported with
[type information](#type-information).

The selector's result itself doesn't need a rule: the type of `useObject` only accepts a plain
object, an array, a `Map` or a `Set`, so returning a class instance, a `Date` or a string
doesn't compile.

---

### avoid-use-all-state

A warning for `useAllState()` and `useSelect((state) => state)`, which subscribe to every
state change. Selecting only the fields a component uses lets it skip renders when other
fields change.

```tsx
const state = useAllState<State>();                         // Warning
return <p>{state.user.name}</p>;

const name = useSelect((state: State) => state.user.name);  // OK
return <p>{name}</p>;
```

Also for `useSelector` and `useObject` with a selector that returns the whole state. Not
reported in tests. With [type information](#type-information), not reported when the state is
a number, string or boolean, since then the component needs all of it. Otherwise, when the
component really needs the whole state, use `// eslint-disable-next-line`.

Quick fix (automatic): replace it with one `useSelect` for each path the component reads, named
after the path:

```tsx
const state = useAllState<State>();                          // Before
const label = state.user.name + state.user.age;

const userName = useSelect((state: State) => state.user.name); // After
const userAge = useSelect((state: State) => state.user.age);
const label = userName + userAge;
```

`const { user, items } = useAllState<State>()` becomes one `useSelect` for each property. The
fix is not offered when the component uses the state itself (like `console.log(state)`), when
the state type is not written in the code (like in `useAllState<State>()` or
`const state: State = useAllState()`) and can't be found with [type information](#type-information),
or when a new name is already used.

---

### store-in-selector

An error for a selector of `useSelect`, `useSelector` or `useObject`, or a condition of
`waitCondition`, `dispatchWhen` or `useDispatchWhen`, that dispatches, or reads the state from
somewhere other than its parameter. This helps prevent repeated side effects and decisions
based on stale state.

```tsx
const state = useAllState<State>();
const items = useSelect((s: State) => state.items);                            // Error
const items = useSelect((s: State) => store.state.items);                      // Error
const items = useSelect((s: State) => { dispatch(new X()); return s.items; }); // Error
const items = useSelect((s: State) => s.items);                                // OK
```

Kiss runs selectors and conditions with the current state, many times, on every state change.
A variable with the whole state, from `useAllState`, has the state of the last render, which
may be outdated.

Reports dispatches (any call named like a dispatch, like `dispatch` or `x.dispatchAndWait`),
`store.state`, `this.state` (in actions), and variables with the whole
state: from `useAllState`, or from a selector that returns the whole state, like
`useSelect((state) => state)`. Values selected by other selectors are fine, like props:

```tsx
const ready = useSelect((s: State) => s.ready);
const count = useSelect((s: State) => ready ? s.items.length : 0); // OK
```

With [type information](#type-information), it finds stores imported from other files.

Quick fix (automatic): replace `store.state`, `this.state`, or a variable with the whole state,
with the parameter. Not offered when the selector has no parameter, or it's destructured, or
another variable hides its name there.

---

### no-fetch-in-component-or-hook

An opt-in warning for direct `fetch` and Axios requests in React components and custom
hooks. This includes effects, event handlers and other callbacks defined inside them,
even in files that don't import Kiss.

Move the request into a Kiss action or a service the action calls. This lets every
component that dispatches the action share its loading, retry and error handling.

```js
// In the rules of your ESLint config
'kiss-for-react/no-fetch-in-component-or-hook': 'warn',
```

```tsx
function UserPage() {
  useEffect(() => {
    void fetch('/api/users'); // Warning
  }, []);

  return <button onClick={() => axios.get('/api/users')}>Reload</button>; // Warning
}
```

If `LoadUsers` loads the users, dispatch it on mount and when the user clicks the button.

```tsx
function UserPage() {
  const dispatch = useDispatch();
  useStoreEffect({ onMount: store => store.dispatch(new LoadUsers()) });
  return <button onClick={() => dispatch(new LoadUsers())}>Reload</button>;
}
```

You can still use `useEffect` for UI work like focusing an input. Enable this rule
in the files where you want actions to handle network requests.

The rule recognizes the global `fetch`, including `window.fetch` and `globalThis.fetch`,
and requests like `axios(config)`, `axios.get()` and `axios.post()`. It recognizes Axios
default imports under any name and local `const` clients created with `axios.create()`.
It doesn't follow calls into separate functions or clients imported from your own modules.
There's no automatic fix because the action and its state changes depend on your app.

---

### dispatch-in-render

A warning for a dispatch that runs while a component renders. This helps prevent infinite
render loops when the dispatched action changes state.

```tsx
function User() {
  const dispatch = useDispatch();
  dispatch(new LoadUser());                                               // Warning
  useStoreEffect({ onMount: (store) => store.dispatch(new LoadUser()) }); // OK
  return <button onClick={() => dispatch(new LoadUser())} />;             // OK
}
```

Checks the body of function components (functions whose name starts with an uppercase letter,
and that return JSX or call hooks, functions wrapped in `memo` or `forwardRef`, and top-level
functions that return JSX), and of custom hooks (functions whose name is `use` followed by an
uppercase letter or a digit, like `useUser`). Dispatches in event handlers, effects,
`useStoreEffect` callbacks, and other nested functions, are not reported. Dispatches in a function
called right away, like `(() => dispatch(new LoadUser()))()`, are reported.

It recognizes the functions returned by `useDispatch`, `useDispatchAndWait` and the other
dispatch hooks, the methods of `useStore()`, stores created in the same file, and variables and
parameters typed `Store<...>`. With
[type information](#type-information), it also finds stores imported from other files.

---

### store-state-in-render

A warning for reading `store.state` while a component renders. This check helps prevent the UI
from showing stale data because a direct read doesn't subscribe the component to changes.

```tsx
import { store } from './store';

function User() {
  const name = store.state.user.name;                         // Warning
  const name = useSelect((state: State) => state.user.name);  // OK
}
```

Reading `store.state` in event handlers and effects is fine. Checks the same functions as
[`dispatch-in-render`](#dispatch-in-render). It needs [type information](#type-information) to
know that `store` is a Kiss store, unless the store is created in the same file, or its type is
written, like `store: Store<State>`.

Quick fix (suggestion): read it with `useSelect`, adding the import if needed:

```tsx
const name = store.state.user.name;                         // Before
const name = useSelect((state: State) => state.user.name);  // After
```

Not offered when the read doesn't run on every render (inside an `if`, a loop or a nested
function, after `&&`, or after an early `return`), since a hook can't be called there. Also not
offered when it reads the whole `store.state`, or when the function has a lowercase name (not a
component or a hook).

---

### then-on-dispatch-and-wait

A warning for `.then(...)` on the promise returned by `dispatchAndWait`, when the callback
ignores the status. When the action fails with a `UserException` (which is shown to the user),
or is aborted, the promise still resolves, so the callback runs anyway. Checking
`status.isCompletedOk` helps prevent the app from closing a form or showing a success message
after a failed save.

```ts
dispatchAndWait(new SaveUser()).then(() => navigate('/home'));    // Warning
dispatchAndWait(new SaveUser()).then((status) => {                // OK
  if (status.isCompletedOk) navigate('/home');
});
```

Checks the `dispatchAndWait` of the store, of actions, of `useStore()`, and the function returned
by `useDispatchAndWait()`. Without [type information](#type-information), any call named
`dispatchAndWait` is checked, like `api.dispatchAndWait(...)`. With it, only the ones that return
a promise of an `ActionStatus`. Not reported when the callback reads or destructures its
parameter, or names it with a leading `_`, like `_status`. If the callback must always run, use `.finally(...)` instead.

Quick fix (suggestion): wrap the callback's body in `if (status.isCompletedOk) { ... }`, adding
the `status` parameter if needed.

---

### conditional-status-hook

An error for `useIsWaiting`, `useIsFailed` or `useExceptionFor` called after `||`, `&&` or
`??`, or in a branch of `? :`. This prevents hook order errors when a condition changes
between renders. To ask about several actions, pass an array of action types.

```tsx
const isLoading = useIsWaiting(LoadUser) || useIsWaiting(LoadPosts); // Error
const isLoading = useIsWaiting([LoadUser, LoadPosts]);               // OK

const isBusy = useIsWaiting(LoadUser) && useIsWaiting(LoadPosts);    // Error, no fix
const isLoadingUser = useIsWaiting(LoadUser);                        // OK
const isLoadingPosts = useIsWaiting(LoadPosts);
const isBusy = isLoadingUser && isLoadingPosts;
```

React's `rules-of-hooks` rule (from `eslint-plugin-react-hooks`) also reports these calls. This
rule says how to fix them, and fixes them when it can.

Quick fix (automatic): when all the operands call the same hook, with the same options, and the
operator means "any of them", replace them with one call with an array of all the action types,
in the same order. This gives the same result. The operator is `||` for `useIsWaiting` and
`useIsFailed`, and `||` or `??` for `useExceptionFor`, which returns the exception of the first
type in the array that has one. For example, `useIsWaiting([LoadUser, LoadPosts]) ||
useIsWaiting(LoadComments)` becomes `useIsWaiting([LoadUser, LoadPosts, LoadComments])`. The
action types must be known to be classes or arrays. With [type information](#type-information),
an array in a variable is spread, like `useIsWaiting([...types, LoadComments])`. Without it, only
names that start with an uppercase letter are taken as classes. Other cases, like `&&`, have no
fix: call each hook in its own line, and then combine the results.

---

### stale-state-after-await

An error for an async `reduce` that copies `this.state` to a local variable before an `await`,
and uses that variable after the `await` to build the state it returns. `this.state` always
has the current state, but the variable keeps the old one. This check helps prevent the
reducer from overwriting changes other actions made during the wait.

```ts
async reduce() {
  const s = this.state;
  const user = await api.loadUser();

  return (state: State) => s.copy({ user });     // Error
  return (state: State) => state.copy({ user }); // OK
}
```

Uses that build the returned state are the ones in the `return`, and in other local
variables that end up in the `return`:

```ts
async reduce() {
  const s = this.state;
  const user = await api.loadUser();
  const newState = s.copy({ user }); // Error
  return () => newState;
}
```

Uses in a condition, like `if (s.user === null)`, and inside an `await`, like
`await api.load(s.id)`, are not reported. The order is the source order, so an `await`
inside an `if` counts for the code after the `if`, but not for the `else` branch.

Only copies of the whole state are checked, like `const s = this.state`. Copies of a part, like
`const items = this.state.items`, and destructuring, like `const { items } = this.state`, are not.

Quick fix (suggestion): use the state parameter of the returned function (or `this.state`)
instead of the variable.

---

### prefer-state-parameter

A warning for `this.state` inside the function returned by an async `reduce`. Using the state
parameter makes it clear that the update uses the latest state supplied by Kiss.

```ts
async reduce() {
  const user = await api.loadUser();

  return (state: State) => this.state.copy({ user }); // Warning
  return (state: State) => state.copy({ user });      // OK
}
```

The returned function gets the current state as its parameter, so use it. When that function
runs, `this.state` has the same value, so this is not a bug. But reading `this.state` there
hides that the function gets the state, and it's easy to confuse with reading it before an
`await` (see [`stale-state-after-await`](#stale-state-after-await)).

Quick fix (automatic): replace `this.state` with the parameter. If the function has no
parameter, the fix also adds a `state` parameter, with its type, but only with
[type information](#type-information):

```ts
return () => this.state.copy({ user });             // Before
return (state: State) => state.copy({ user });      // After
```

Not offered when the parameter is destructured, or when another variable hides its name where
`this.state` is read. When adding the parameter, also not when the name `state` is already used
there, or when the state type has no name, like `{ count: number }`.

---

### no-state-mutation

An error for code that changes the state in place, instead of creating a new state. Kiss
compares states by identity (`===`). This check helps prevent updates that Kiss would neither
render nor persist.

```ts
reduce() {
  this.state.items.push(item);                      // Error
  this.state.count = 5;                             // Error
  return new State([...this.state.items, item], 5); // OK
}

const items = useSelect((state: State) => state.items.sort());     // Error
const items = useSelect((state: State) => state.items.toSorted()); // OK
```

It reports assignments (`=`, `+=`, `++`, `delete`), `Object.assign(state, ...)`, and
array mutations (`push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`,
`fill`, `copyWithin`).

With [type information](#type-information), the rule also checks the following
operations, including changes that `Object.freeze()` cannot prevent.

* Local and UTC setters on `Date`, such as `setTime` and `setUTCFullYear`.
* Writes to `Map`, `Set`, `WeakMap` and `WeakSet`, including `getOrInsert` and
  `getOrInsertComputed` on maps.
* `append`, `delete`, `set` and `sort` on `URLSearchParams`.
* Writes to typed arrays and `DataView`, including shared views created with
  `subarray()` or a view constructor on a state buffer. The rule also checks
  `Atomics` writes and methods that resize, grow or transfer buffers.

```ts
this.state.date.setTime(0);              // Error
new Date(this.state.date).setTime(0);    // OK, changes a copy
this.state.bytes.subarray(1).fill(0);    // Error, shares storage
this.state.bytes.slice(1).fill(0);       // OK, changes a copy
```

It checks:

* `this.state` and `this.initialState` in actions.
* `this` and its fields in instance methods, getters, setters and function fields of state
  classes, identified automatically or annotated with `@stateClass`. Arrow callbacks retain
  the instance�s `this`. Constructors are excluded so fields can be initialized. Static
  methods, nested regular functions with their own `this`, and unrelated classes are excluded.
* The state parameter of the function returned by an async `reduce`, of the selectors of
  `useSelect`, `useSelector` and `useObject`, of the conditions of `waitCondition`, `dispatchWhen` and
  `useDispatchWhen`, and of the function of `UpdateStateAction`.
* The state from `useAllState()`, and the value from a `useSelect` (or `useSelector`) that
  returns a part of the state, like `useSelect((state: State) => state.items)`.

Changing new objects is fine, like `const items = [...this.state.items]; items.push(x)`.
Methods that return a new array, like `toSorted`, are fine too. The same applies inside
state methods:

```ts
@stateClass
class Counter {
  constructor(readonly count: number) {}

  increment() {
    this.count++; // Error (also rejected by TypeScript because count is readonly).
  }

  next() { return new Counter(this.count + 1); } // OK.
  isPositive() { return this.count > 0; }         // OK: a query can return a boolean.
  unchanged() { return this; }                   // OK: no state was modified.
}
```

The rule checks writes inside a getter, but stops following the value returned by a
getter it recognizes because that value may be a fresh object. For example, if
`get date()` returns `new Date(this.timestamp)`, calling `this.date.setTime(0)` only
changes a temporary date. This also means the rule can miss a mutation through a
getter that returns a stored object. The rule does not trace arbitrary helper calls.

Without type information the rule checks direct paths such as `this.state.items.push(x)`.
It recognizes array mutators by name. It avoids guessing whether methods like `setTime`
or `add` mutate a built-in object or return a new instance of an application class.

With type information the rule avoids guessing the type of a method's receiver
when it is `any`. The rule follows `store.state`, aliases such as
`const items = this.state.items`, loops, array callbacks and `forEach` callbacks over
maps and sets. It also follows elements returned by `at`, `find` and `findLast` on arrays
and `get` on maps. After reassignment, a variable may refer to a copy, so the rule
stops following it. The rule also skips rest bindings and bindings with default values.

Quick fix (suggestion): for `sort`, `reverse` and `splice`, when the result is used, use
`toSorted`, `toReversed` or `toSpliced`. Only with type information, and when your
TypeScript `lib` has them (ES2023).

---

### reduce-without-await

A warning for an async `reduce` without any `await`. Removing an unnecessary `async` avoids
unnecessary waiting indicators and keeps synchronous actions compatible with `dispatchSync`.

```ts
async reduce() {                         // Warning
  return (state: State) => state.add(1);
}

reduce() {                               // OK
  return this.state.add(1);
}
```

This doesn't lose state changes, since the returned function gets the current state. But
the `async` makes the action async for nothing: `dispatchSync` throws, `isWaiting` is true
for a moment, and the component renders one more time.

Not reported when the action is async anyway (its `before` is async, or it sets
`checkInternet`), when it uses `retry` or `unlimitedRetryCheckInternet` (which need an async
`reduce`), when it overrides
`wrapReduce`, or when `reduce` may return a promise. Without
[type information](#type-information), any returned value other than a function, `null` or
`undefined` may be a promise, like `return loadReducer()` or `return this.state.add(1)`. With it,
only values whose type may be a promise, or is `any` or `unknown`. An `await` inside a nested
function doesn't count. With type information, it also finds `before`, `checkInternet` and
`retry` inherited from superclasses in other files.

Quick fix (suggestion): make `reduce` sync. It removes `async`, and turns `return () => x` and
`return (state) => x` into `return x`, with `this.state` instead of `state`:

```ts
async reduce() { return (state: State) => state.add(1); } // Before
reduce() { return this.state.add(1); }                    // After
```

The suggestion is not offered when `reduce` has a declared return type, or when it returns
something other than `null`, `undefined`, or an arrow function. Also not when a returned arrow
function is async, has a block body, has more than one parameter, or destructures its parameter.

---

### prefer-return-null

A warning for a reducer that returns the state unchanged. Kiss treats this the same as
returning `null`. Returning `null` makes it clear that the reducer intentionally skipped the
update.

```ts
reduce() {
  if (this.state.user === null) return this.state; // Warning
  if (this.state.user === null) return null;       // OK
  ...
}

async reduce() {
  await api.save();
  return (state: State) => state;                  // Warning
  return null;                                     // OK
}
```

For an async `reduce`, it reports returned functions like `(state) => state`,
`() => this.state`, and `(state) => { return state; }`. Not reported when `reduce` seems to
mutate the state, like `this.state.items.push(x)`, since the problem there is the mutation.

Quick fix (automatic): return `null`. Not offered when the declared return type of `reduce`
doesn't accept `null`, like `reduce(): State`.

---

### async-after

An error for an `async after()` method, or an `after()` that returns a promise. This check
helps prevent cleanup from racing with the next action. Kiss requires `after` to be sync. It
doesn't wait for the promise, so the code after the first `await` runs after the action
finished, and its errors are only logged.

```ts
async after() { await this.cleanup(); } // Error
after() { this.cleanup(); }             // OK
```

TypeScript allows it, since `void` methods can be overridden with async ones. Without type
information, an `after()` is reported if it's `async`, or if its declared return type is a
`Promise`. With [type information](#type-information), also if it returns a promise without
declaring it, like `after() { return this.cleanup(); }`.

Quick fix (suggestion): remove `async`. Only when `after` has no `await`, no declared return
type, and doesn't return a value.

---

### after-throws

A warning for a `throw` in the `after` method of an action, outside a `try` that catches it.
This helps prevent cleanup failures from going unnoticed, since Kiss only logs errors thrown
by `after`.

```ts
after() {
  if (this.state.user === null) throw new Error('No user'); // Warning
}

after() {
  try {
    if (this.state.user === null) throw new Error('No user'); // OK
  } catch (error) {
    console.log(error);
  }
}
```

A `throw` inside a `try` with only a `finally`, or inside a `catch`, is reported. A `throw`
inside a function declared in `after`, like a callback, is not reported, since it may run
somewhere else.

---

### missing-super-in-override

An error for an override that skips a required call to `super` or replaces a method that must
not be overridden. This prevents overrides from silently disabling optimistic updates,
pagination or other built-in behavior.

- `reduce()` in a subclass of `OptimisticCommand`. Its `reduce` does the optimistic update,
  so overriding it turns that off. Implement `optimisticValue`, `getValueFromState`,
  `applyValueToState` and `sendCommandToServer` instead.

- `reduce()` in a subclass of `LoadPages`. Its `reduce` loads the pages and puts them in the
  state, so overriding it turns that off. Implement `getPagesFromState`, `applyPagesToState`,
  `initialPageParam`, `loadPage` and `nextPageParam` instead.

- In a subclass of `LoadPages`: an `abortDispatch()` that doesn't call `super.abortDispatch()`
  (a `'next'` or `'previous'` then runs while another load of the list is running, or when
  there is no page in that direction), an `ignoreFresh` or `ignoreThrottle` getter that
  doesn't read `super.ignoreFresh` or `super.ignoreThrottle` (a `'next'` or `'previous'` is
  then aborted while the list is fresh or throttled), and a `scopeKey` getter (it's
  `pagesKeyParams()`, which the `LoadPages` uses to find the other loads of the same list;
  override `pagesKeyParams()` instead).

  ```ts
  class LoadTodos extends LoadPages<State, Todo[], string | null> {
    abortDispatch() { return this.state.todos === null; }                           // Error
    abortDispatch() { return super.abortDispatch() || this.state.todos === null; }  // OK
    get ignoreFresh() { return this.force; }                                        // Error
    get ignoreFresh() { return this.force || super.ignoreFresh; }                   // OK
  }
  ```

- `reduce()` in a subclass of `OptimisticSync`. Its `reduce` does the optimistic update, and
  sends the requests to the server, so overriding it turns that off. Implement
  `valueToApply`, `applyOptimisticValueToState`, `getValueFromState` and `sendValueToServer`
  instead.

- `reduce()` in a subclass of `OptimisticSyncWithPush`, for the same reason. Implement
  `valueToApply`, `applyOptimisticValueToState`, `getValueFromState`, `sendValueToServer` and
  `getServerRevisionFromState` instead.

- `reduce()` in a subclass of `ServerPush`. Its `reduce` ignores the stale pushes, and records
  the server revisions, so overriding it turns that off. Implement `associatedAction`,
  `pushMetadata`, `applyServerPushToState` and `getServerRevisionFromState` instead.

At runtime, Kiss also checks the overridden `reduce()` (and the `scopeKey` of a `LoadPages`):
the dispatch throws a `StoreException`. This rule finds the mistake earlier, in the editor.
Without type information, only the superclasses declared in the same file are found. With
[type information](#type-information), also the ones in other files.

Note: `before()` doesn't need to call `super.before()`, and this rule doesn't report it. The
default `before()` does nothing, and the internet check of `checkInternet` is done by the
store, before it calls `before()`.

---

### lifecycle-method-call

An error for calling a lifecycle method of an action, like `reduce`, `before`, `after` or
`wrapError`, from outside the action. Kiss calls these methods when the action is dispatched,
in the right order, with the store, the state and the action features set up. This check
prevents direct calls from bypassing that setup. Dispatch the action instead.

```ts
const state = new LoadUser().reduce();                      // Error
const status = await store.dispatchAndWait(new LoadUser()); // OK
```

It's also reported in tests, where it's a common way to "test the reducer". Dispatch the
action with `dispatchAndWait`, and then check the state.

The lifecycle methods are `protected` in `KissAction`, so TypeScript already reports
`action.reduce()` when `action` is typed as `KissAction`. But an action that overrides one of
them without writing `protected` makes it public, so `new LoadUser().reduce()` compiles. This
rule reports it anyway.

The methods are the ones Kiss calls:

- `KissAction`: `reduce`, `before`, `after`, `wrapError`, `wrapReduce`, `abortDispatch`,
  `abortReduce`, `hasInternet`, `nonReentrantKeyParams`, `computeNonReentrantKey`,
  `debounceLockBuilder`, `ignoreOldKeyParams`, `computeIgnoreOldKey`, `throttleLockBuilder`,
  `freshKeyParams`, `computeFreshKey`, `sequentialKeyParams`, `discardQueueOnError`,
  `createPollingAction`, `pollingKeyParams`, `computePollingKey` and `shouldRetry`.
- `OptimisticCommand`: `optimisticValue`, `applyValueToState`, `getValueFromState`,
  `sendCommandToServer`, `applyServerResponseToState`, `reloadFromServer`, `rollbackState`,
  `shouldRollback`, `shouldReload`, `shouldApplyReload` and `applyReloadResultToState`.
- `OptimisticSync` and `OptimisticSyncWithPush`: `optimisticSyncKeyParams`,
  `computeOptimisticSyncKey`, `valueToApply`, `applyOptimisticValueToState`,
  `getValueFromState`, `sendValueToServer`, `applyServerResponseToState`, `onFinish`,
  `ifShouldSendAnotherRequest` and `getServerRevisionFromState`.
- `LoadPages`: `getPagesFromState`, `applyPagesToState`, `initialPageParam`, `loadPage`,
  `nextPageParam`, `previousPageParam` and `pagesKeyParams`.
- `ServerPush`: `associatedAction`, `pushMetadata`, `applyServerPushToState` and
  `getServerRevisionFromState`.

Calls with `this` or `super`, inside the action itself, are not reported.

Without type information, the action must be `new X(...)` (or a `const` initialized with it),
where `X` is an action class declared in the same file. With
[type information](#type-information), any expression whose type is an action.

---

### retry-requires-async-reduce

An error for an action with `retry` or `unlimitedRetryCheckInternet` whose `reduce` is sync.
This prevents dispatch failures caused by enabling retries on a reducer that cannot use them.

```ts
class LoadText extends Action {
  retry = { on: true }; // Error
  reduce() { ... }
}

class LoadText extends Action {
  unlimitedRetryCheckInternet = true; // Error
  reduce() { ... }
}

class LoadText extends Action {
  retry = { on: true }; // OK
  async reduce() { ... }
}
```

Retry only works with async reducers. A sync reducer is a pure function of the state, so if
it fails once, it fails again. Dispatching this action fails with a `StoreException`, even if
the reducer succeeds.

Any `retry` options turn retry on, like `retry = { maxRetries: 5 }`. Not reported for
`retry = { on: false }`, or for `unlimitedRetryCheckInternet = false`. The property and the
sync `reduce` must be declared in the same class.

Quick fixes (suggestions): remove the property, or make `reduce` async. The second one adds
`async`, and turns each `return x` into `return () => x`, since an async reducer returns a
function:

```ts
reduce() { return this.state.add(1); }              // Before
async reduce() { return () => this.state.add(1); }  // After
```

The second one is not offered when `reduce` has a declared return type.

---

### retry-without-non-reentrant

A warning for an action with `retry`, but not `nonReentrant`. For most actions, enabling
`nonReentrant` prevents duplicate requests while an earlier dispatch is still retrying.

```ts
class LoadText extends Action {
  retry = { on: true };     // Warning
  async reduce() { ... }
}

class LoadText extends Action {
  retry = { on: true };     // OK
  nonReentrant = true;
  async reduce() { ... }
}
```

Not reported when the action (or its superclass) declares `nonReentrant`, even as `false`,
or overrides `abortDispatch`. Also not reported for `OptimisticCommand`, which is always
non-reentrant, for `LoadPages`, which already runs one load per list at a time and can't use
`nonReentrant`, for `OptimisticSync`, `OptimisticSyncWithPush` and `ServerPush`, which can't
use `retry` nor `nonReentrant` (see
[`incompatible-action-features`](#incompatible-action-features)), with
`unlimitedRetryCheckInternet`, which is already non-reentrant, with `throttle` or `fresh`,
which can't be combined with `nonReentrant`, for `retry = { on: false }`, for a sync `reduce`
(see [`retry-requires-async-reduce`](#retry-requires-async-reduce)), or in tests. The action
itself must declare `retry`. With
[type information](#type-information), it also checks the superclasses of other files.

Quick fix (suggestion): add `nonReentrant = true;`.

---

### async-feature-in-sync-action

A warning for `nonReentrant` or `checkInternet` in an action whose `reduce` is sync. This
avoids redundant concurrency checks and unexpected failures in `dispatchSync`.

```ts
class Increment extends Action {
  nonReentrant = true;                       // Warning
  reduce() { return this.state.add(1); }
}

class Increment extends Action {
  checkInternet = { dialog: true };          // Warning
  reduce() { return this.state.add(1); }
}
```

A sync action finishes during its dispatch, so it never runs twice at the same time, and
`nonReentrant` does nothing. And a sync reducer doesn't use the network, but `checkInternet`
makes the action async, so `dispatchSync` of it throws.

Not reported when the action (or its superclass) overrides `before` or `wrapReduce`, which
may make it async, or in tests. `nonReentrant` is also not reported when the action sets
`checkInternet`, `retry` or `unlimitedRetryCheckInternet`. For the last two, see
[`retry-requires-async-reduce`](#retry-requires-async-reduce). With
[type information](#type-information), it also checks the superclasses of other files.

Quick fix (suggestion): remove the property.

---

### incompatible-action-features

An error for action features that can't be combined in the same action. This prevents a
`StoreException` at dispatch, for example when an action combines `throttle` and
`nonReentrant`.

```ts
class LoadText extends Action {
  throttle = 1000;
  nonReentrant = true; // Error
  async reduce() { ... }
}

class SaveText extends OptimisticCommand<State, string> {
  nonReentrant = true; // Error: an `OptimisticCommand` is already non-reentrant.
  ...
}

class ToggleLike extends OptimisticSync<State, boolean> {
  retry = { on: true }; // Error: an `OptimisticSync` can only use `checkInternet`.
  ...
}

class PushLike extends ServerPush<State> {
  checkInternet = { dialog: false }; // Error: a `ServerPush` can't use any feature.
  ...
}
```

These are the combinations it reports (the same ones the store checks when the action is
dispatched):

- `debounce` with `retry` or `sequential`.
- `throttle` with `nonReentrant`.
- `fresh` with `nonReentrant` or `throttle`.
- Polling (`poll`) with `retry` or `debounce`. Add them to the action returned by
  `createPollingAction()` instead.
- `unlimitedRetryCheckInternet` with any of `retry`, `checkInternet`, `nonReentrant`,
  `debounce`, `throttle`, `fresh`, `sequential` or `poll`. It already retries, checks the
  internet, and is non-reentrant.
- `ignoreOld` with `nonReentrant`, `unlimitedRetryCheckInternet` or `sequential`. With them,
  two actions with the same key never run at the same time, or already apply their results in
  the dispatch order.
- An `OptimisticCommand` with `nonReentrant`, `debounce`, `throttle`, `fresh`, `poll`,
  `unlimitedRetryCheckInternet` or `ignoreOld`, or with a `retry` that retries forever
  (`maxRetries: -1` or `unlimitedRetries: true`).
- An `OptimisticSync` or an `OptimisticSyncWithPush` with any feature other than
  `checkInternet`: `nonReentrant`, `retry`, `debounce`, `throttle`, `fresh`, `sequential`,
  `poll`, `unlimitedRetryCheckInternet` or `ignoreOld`.
- A `LoadPages` with `nonReentrant` (it already runs one load per list at a time) or
  `ignoreOld` (it already aborts the older loads of the list).
- A `ServerPush` with any feature, including `checkInternet`. It should be used alone.

A feature is on unless it's set to `false`, `null`, `undefined`, `0` or `''`. But `retry` is
also off when it has `on: false`, `unlimitedRetryCheckInternet` is on unless it's `false`,
`null` or `undefined`, and `poll` unless it's `undefined`. Any other value, like
a constant, counts as on. With [type information](#type-information), a value whose type is
`true`, `false`, `null` or `undefined` (like `const OFF = false`) counts as that value. `poll`
also counts as a constructor parameter property, like `constructor(readonly poll = Poll.once)`,
and is on even without a default value. Features inherited from superclasses count
too, so a subclass that turns one off (like `retry = { on: false }`) is fine. The problem is
reported in the class that declares at least one of the two features. Without
[type information](#type-information), only the superclasses declared in the same file are
known. Also reported in tests.

Quick fixes (suggestions): remove one of the two features (the ones declared in the class).

---

### polling-with-caveat

An error for `checkInternet`, `nonReentrant`, `throttle`, `fresh` or `sequential` in an action
with polling (`poll`), the one that starts and stops the polling. These features can be
combined with polling, but only if you add them to the action returned by
`createPollingAction()`, and not to the action with `poll`. They can abort, fail or delay a
dispatch, and can't tell a `Poll.stop` apart from a regular tick. This check helps keep
`Poll.stop` available even when the device is offline.

- With `checkInternet`, a `Poll.stop` dispatched while there is no internet fails (or is
  aborted, with `{ abort: true }`).
- With `nonReentrant`, a `Poll.stop` dispatched while a run is in progress is ignored.
- With `throttle`, a `Poll.stop` dispatched inside the throttle period is ignored.
- With `fresh`, a `Poll.stop` dispatched while the data is fresh is ignored.
- With `sequential`, a `Poll.stop` has to wait for its turn in the queue.

```ts
class PollPrices extends Action {
  constructor(readonly poll = Poll.once) { super(); }
  throttle = 5000; // Error
  createPollingAction() { return new LoadPrices(); }
  ...
}
```

Instead, add them to the tick action:

```ts
class PollPrices extends Action {
  constructor(readonly poll = Poll.once) { super(); }
  createPollingAction() { return new LoadPrices(); }
  ...
}

class LoadPrices extends Action {
  throttle = 5000; // OK
  ...
}
```

`poll` counts as a property or as a constructor parameter property. Features inherited from
superclasses count too. The problem is reported in the class that declares the feature or
`poll`: in the feature, if the class declares it, or else in `poll`. Without
[type information](#type-information), only the superclasses declared in the same file are
known. Also reported in tests. The features that can't be combined with polling at all, like
`retry`, are reported by [`incompatible-action-features`](#incompatible-action-features).

Quick fix (suggestion): remove the feature, when the class declares it. Then add it to the
tick action.

---

### polling-action-restarts-polling

A warning for a `createPollingAction()` that creates the action with `Poll.start`, `Poll.stop`
or `Poll.runNowAndRestart`. Using `Poll.once` or omitting `poll` on each tick prevents the
tick from disrupting the polling schedule.

```ts
class PollPrices extends Action {
  constructor(readonly poll = Poll.once) { super(); }
  createPollingAction() { return new PollPrices(Poll.start); } // Warning
  createPollingAction() { return new PollPrices(this.poll); }  // Warning
  createPollingAction() { return new PollPrices(Poll.once); }  // OK
  createPollingAction() { return new PollPrices(); }           // OK: `Poll.once` by default.
  ...
}
```

It checks the `new` expressions that `createPollingAction()` returns:

- An argument that is `Poll.start`, `Poll.stop` or `Poll.runNowAndRestart`.
- An argument that is `this.poll`, which is `Poll.start` or `Poll.runNowAndRestart` while the
  polling runs.
- A missing `poll` argument, when the default value of the class's `poll` parameter is not
  `Poll.once`, like `constructor(readonly id: string, readonly poll = Poll.start)`. Also a class
  whose `poll` property is not `Poll.once`. Without [type information](#type-information), the
  class (and its superclasses) must be declared in the same file.

Also reported in tests.

Quick fix (suggestion): use `Poll.once`, or add it as the last argument. Not offered for
`this.poll` or a missing argument when `Poll` is not imported, nor for a missing argument when
`poll` is not the next parameter.

---

### server-push-associated-action

An error for a `ServerPush` whose key never matches the key of its associated action, the
`OptimisticSyncWithPush` class that `associatedAction()` returns. Matching keys let Kiss match
incoming server updates to the correct pending requests.

```ts
class ToggleLike extends OptimisticSyncWithPush<State, boolean> {
  optimisticSyncKeyParams() { return this.itemId; }
  ...
}

class PushLike extends ServerPush<State> {
  associatedAction() { return ToggleLike; }         // Error: no optimisticSyncKeyParams().
  ...
}

class PushLike extends ServerPush<State> {
  associatedAction() { return ToggleLike; }
  optimisticSyncKeyParams() { return this.itemId; } // OK
  ...
}
```

By default, the key of an `OptimisticSyncWithPush` is
`[this.constructor, this.optimisticSyncKeyParams()]`, and the key of a `ServerPush` is
`[this.associatedAction(), this.optimisticSyncKeyParams()]`. They never match when:

- `associatedAction()` returns an abstract class. The actions that are dispatched are of its
  subclasses, so their keys use the subclasses. Not reported when the push overrides
  `computeOptimisticSyncKey()`.
- The associated action overrides `computeOptimisticSyncKey()`, and the push doesn't.
- Only one of them overrides `optimisticSyncKeyParams()`. This is checked in the concrete
  push classes, when neither overrides `computeOptimisticSyncKey()`.

Methods inherited from superclasses count too. `associatedAction()` must return the class
directly, like `return ToggleLike;`. Without [type information](#type-information), that class
(and the superclasses of both) must be declared in the same file. Returning a class that is not
an `OptimisticSyncWithPush` is already a TypeScript error, so this rule doesn't report it. Also
reported in tests.

---

### extend-base-action

A warning for an action that extends `KissAction` directly, instead of your app's base action,
like `abstract class Action extends KissAction<State> {}`. Using the base action keeps shared
helpers, such as getters for parts of the state, available to all your actions.

```ts
class LoadUser extends KissAction<State> { ... } // Warning
class LoadUser extends Action { ... }            // OK
```

If there is no base action, the warning says to create one. Not reported for abstract
classes, actions with a generic state (like `KissAction<St>`), or in tests.

A base action is an abstract class that extends `KissAction` directly, with the same state.
Without [type information](#type-information), it only finds the ones declared in the same
file, before the action. With it, also the ones exported from the other files of your project.

Quick fixes (suggestions): extend the base action, one for each base action found (up to
3). It adds the import of the base action, and removes the import of `KissAction` if it's
no longer used.

---

### dependencies-cast-in-action

The rule warns when an action casts `store.deps`, `store.env` or `store.config`. Specify the
types so the action can use `this.deps`, `this.env` and `this.config` directly. This helps
prevent type assertions from hiding mistakes in how actions use store dependencies.

**For several class actions**, specify the types once in a base action. Each subclass
inherits them.

```ts
abstract class Action extends KissAction<State, Dependencies, Environment, Config> {}

class LoadUser extends Action {
  async reduce() {
    const user = await this.deps.api.loadUser();
    return (state: State) => state.copy({ user });
  }
}
```

**For an individual class action**, specify the types directly on `KissAction`.
For example, `class LoadUser extends KissAction<State, Dependencies>` gives the
same reducer typed access to `this.deps`.

**For function actions**, call `configureActions` once. It returns a `createAction`
function that gives each action the same types.

```ts
const createAction = configureActions<State, Dependencies, Environment, Config>();
```

In each case, replace `(this.store.deps as Dependencies).api.loadUser()` with
`this.deps.api.loadUser()`.

Both cast syntaxes are reported (`as Dependencies` and `<Dependencies>`), and a chain of casts
(`as unknown as Dependencies`) is reported once, as a whole. The store is `this.store`, or,
with [type information](#type-information), any expression of type `Store`. Not reported in
abstract classes (like the base action), outside actions, or in tests, whose actions may not
extend the base action.

The rule cannot infer which types your store provides.

---

### avoid-abort-dispatch

An opt-in warning for every override of `abortDispatch` in an action. This helps teams avoid
custom dispatch checks when a built-in feature like `nonReentrant` already covers the case.
The Kiss docs call `abortDispatch` "a complex power feature that you may not need to learn".
Most actions should use a feature instead, like `nonReentrant`, `retry` or `checkInternet`.

```ts
class LoadUser extends Action {
  abortDispatch() { return this.state.user === null; } // Warning
}
```

This rule is not in `kiss.configs.recommended`. Turn it on to make each override deliberate,
with an `eslint-disable` comment where you really need it:

```js
rules: {
  'kiss-for-react/avoid-abort-dispatch': 'warn',
}
```

Overrides as a property with a function, like `abortDispatch = () => ...`, are also reported.
Not reported in tests. Without [type information](#type-information), the class (or a
superclass declared in the same file) must declare `reduce`, or extend a class imported from
`kiss-for-react`, directly or through superclasses declared in the same file.

---

### avoid-wrap-reduce

An opt-in warning for every override of `wrapReduce` in an action. This helps teams avoid
writing their own reducer wrappers for features like retries. The Kiss docs call `wrapReduce`
"a complex power feature that you may not need to learn". Most actions should use a feature
instead, like `nonReentrant`, `retry` or `checkInternet`.

```ts
class LoadUser extends Action {
  wrapReduce(reduce: () => ReduxReducer<State>) { ... } // Warning
}
```

This rule is not in `kiss.configs.recommended`. Turn it on to make each override deliberate,
with an `eslint-disable` comment where you really need it:

```js
rules: {
  'kiss-for-react/avoid-wrap-reduce': 'warn',
}
```

Overrides as a property with a function, like `wrapReduce = () => ...`, are also reported.
Not reported in tests. Without [type information](#type-information), the class (or a
superclass declared in the same file) must declare `reduce`, or extend a class imported from
`kiss-for-react`, directly or through superclasses declared in the same file.

---

### missing-key-params

An opt-in warning for a non-reentrant action with fields, that doesn't override
`nonReentrantKeyParams` or `computeNonReentrantKey`. This helps prevent a request for one item
from blocking a request for another. Non-reentrant actions are the ones with
`nonReentrant = true` or `unlimitedRetryCheckInternet` (in the action or a superclass), and
the subclasses of `OptimisticCommand`. By default, the non-reentrant key doesn't depend on the
fields, so all instances share it. For example, `SaveTodo('A')` then blocks `SaveTodo('B')`.

It also warns about a subclass of `OptimisticSync` (or `OptimisticSyncWithPush`) with fields,
that doesn't override `optimisticSyncKeyParams` or `computeOptimisticSyncKey`. Then, while `ToggleLike('A')` has a
request in flight, `ToggleLike('B')` changes the state, but doesn't send its own request. And
the follow-up request of `ToggleLike('A')` only checks item A, so item B may never be sent to
the server.

And about a subclass of `LoadPages` with fields, that doesn't override `pagesKeyParams`. Then
all `LoadComments` load the same list: while `LoadComments('A')` runs, a `'next'` of
`LoadComments('B')` is aborted, and a `'first'` or `'refresh'` of `LoadComments('B')`
aborts the load of `'A'`:

```ts
class SaveTodo extends OptimisticCommand<State> { // Warning
  constructor(readonly todoId: string) { super(); }
}

class LoadTodo extends Action { // Warning
  nonReentrant = true;
  constructor(readonly todoId: string) { super(); }
}

class ToggleLike extends OptimisticSync<State, boolean> { // Warning
  constructor(readonly itemId: string) { super(); }
}

class LoadComments extends LoadPages<State, Comment[], number> { // Warning
  constructor(readonly postId: string) { super(); }
}

class SaveTodo extends OptimisticCommand<State> { // OK
  constructor(readonly todoId: string) { super(); }
  nonReentrantKeyParams() { return this.todoId; }
}

class ToggleLike extends OptimisticSync<State, boolean> { // OK
  constructor(readonly itemId: string) { super(); }
  optimisticSyncKeyParams() { return this.itemId; }
}

class LoadComments extends LoadPages<State, Comment[], number> { // OK
  constructor(readonly postId: string) { super(); }
  pagesKeyParams() { return this.postId; }
}
```

The fields are the class's own constructor parameter properties (like `readonly todoId:
string`), and its own properties, except the static ones, the ones with a function, Kiss's
configuration properties (like `retry`, `pollInterval` or `maxPages`), and the ones starting
with `_`. Not reported for abstract classes.

It's opt-in, since sharing the key is often intended. Without
[type information](#type-information), the class must extend `KissAction`,
`OptimisticCommand`, `OptimisticSync`, `OptimisticSyncWithPush` or `LoadPages` in the same
file (directly, or through its superclasses).

Quick fix (suggestion): override `nonReentrantKeyParams()` (or `optimisticSyncKeyParams()`, or
`pagesKeyParams()`), returning the fields. You may then remove the fields that shouldn't be part of the key.

---

### dispatch-sync-async-action

An error for `dispatchSync` of an async action, since `dispatchSync` only accepts sync
actions. This prevents a runtime exception when the action can't finish synchronously. An
action is async if its `reduce` or `before` returns a promise, or if it sets `checkInternet`
(or inherits it), since the store then checks the internet asynchronously, even if `before` is
sync.

```ts
class LoadUser extends Action {
  async reduce() { ... }
}

abstract class OnlineAction extends Action {
  checkInternet = { dialog: true };
}

class SaveDraft extends OnlineAction {
  reduce() { ... }
}

store.dispatchSync(new LoadUser());  // Error: `reduce` returns a promise.
store.dispatchSync(new SaveDraft()); // Error: it sets `checkInternet`.
store.dispatch(new LoadUser());      // OK
```

It checks any call to a method or function called `dispatchSync`, like `store.dispatchSync(...)`
or `this.dispatchSync(...)`, and the function returned by `useDispatchSync()`, whatever its
name. It also checks the methods the action inherits from its superclasses.

The rule only reports when the action's class is known. With
[type information](#type-information), that's whenever the action's type is a specific
action class. For example, it doesn't report `dispatchSync(action)` when `action` is typed as
`KissAction<State>`. Without type information, the action must be created with `new` (in the
call, or in a `const`), and its class must be declared in the same file.

Quick fixes (suggestions): replace `dispatchSync` with `dispatch` or `dispatchAndWait`. Only
offered for method calls, like `store.dispatchSync(...)`.

---

### dispatch-same-action-twice

An error for the same action object dispatched twice. Using a fresh instance for each dispatch
prevents a `StoreException` and gives each action its own status.

```ts
const action = new LoadUser();
store.dispatch(action);
store.dispatch(action);              // Error
store.dispatch(new LoadUser());      // OK
```

Any dispatch counts: `dispatch`, `dispatchAndWait`, `dispatchSync`, `dispatchWhen`, the actions
in the array of `dispatchAll` and `dispatchAndWaitAll`, and the functions returned by hooks like
`useDispatch()`. That's for the store, `useStore()`, and actions (`this.dispatch(...)`).

Only actions created with `new` and kept in a `const` are checked, between two dispatches in
the same function. Not reported when the dispatches are in different branches of an `if`, `?:`,
`switch`, or `try` and `catch`, or when the code always leaves (with `return`, `throw`, `break`
or `continue`) after the first dispatch. With [type information](#type-information), the action
must be a Kiss action.

Quick fix (suggestion): dispatch a new action, by repeating the `new` expression, like
`new LoadUser()`. Not offered when a variable used in the `new` expression is a different one
(or is not visible) at the second dispatch.

---

### dispatch-before-store-ready

An error for a dispatch right after creating a store with a persistor, without waiting for
`store.ready()`. This prevents a `StoreException` during startup while Kiss is still reading
the persisted state.

```ts
const store = createStore<State>({ initialState: State.initialState, persistor });
store.dispatch(new InitApp());   // Error
await store.ready();
store.dispatch(new InitApp());   // OK
```

The store must be a `const`, created with `createStore` or `new Store` from Kiss, with a
`persistor` option. Only the code of the same function (or module) that creates the store is
checked, in source order. A dispatch is fine after any `await` that waits for `store.ready()`,
like `await Promise.all([store.ready(), ...])`. Dispatches inside other functions, like
`store.ready().then(() => store.dispatch(...))`, are not checked, and neither is `dispatchWhen`.

Quick fix (suggestion): add `await store.ready();` before the dispatch, when the function is
`async`, or at the top level of a module.

---

### dispatch-in-effect

A warning for a dispatch in an effect (`useEffect` or `useLayoutEffect`), which runs when the
component mounts. This helps prevent intermittent `StoreException` errors when a component
mounts while a persistor is still restoring state.

```tsx
function Cards() {
  const dispatch = useDispatch();
  useEffect(() => { dispatch(new FetchCards()); }, []);                   // Warning
  useStoreEffect({ onMount: (store) => store.dispatch(new FetchCards()) }); // OK
}
```

The `onMount`, `onDepsChange` and `onUnmount` of `useStoreEffect` only run after the store is
ready.

Only effects written inline (and not `async`), with a dependency array, in components and custom
hooks, are checked. The dispatch must run when the effect runs (not in a callback inside it), and
must use a dispatch function of the component: from `useDispatch()` and the other dispatch hooks,
or from `useStore()`. `dispatchWhen` is not reported. Effects that check `useIsStoreReady()`, or
call `ready()`, are not reported. With
[type information](#type-information), it's only reported when some file of the project creates
a store with a `persistor`, since otherwise the store is always ready.

Quick fix (suggestion): replace the effect with `useStoreEffect({ onMount })`. The dependencies
become `deps` and `onDepsChange`, and the cleanup function becomes `onUnmount` (no suggestion
when the effect has both). It also imports `useStoreEffect`, and removes a `useDispatch()` that
is not used anymore. No suggestion either when the effect returns something other than a cleanup
function at its end, or when the cleanup uses variables declared in the effect.

---

### dispatch-and-wait-unlimited-retries

A warning for `dispatchAndWait` or `dispatchAndWaitAll` with an action that retries forever,
with `retry = { maxRetries: -1 }`, `retry = { unlimitedRetries: true }`, or
`unlimitedRetryCheckInternet`. The promise never resolves while the action keeps failing (or,
with `unlimitedRetryCheckInternet`, while there is no internet). This warning helps prevent a
loading screen or disabled button from getting stuck during a prolonged outage.

```ts
class LoadText extends Action {
  retry = { maxRetries: -1 };
  async reduce() { ... }
}

await store.dispatchAndWait(new LoadText()); // Warning
store.dispatch(new LoadText());              // OK
```

It checks any call to a method or function called `dispatchAndWait` or `dispatchAndWaitAll`,
like `store.dispatchAndWait(...)` or `this.dispatchAndWait(...)`, and the functions returned by
`useDispatchAndWait()` and `useDispatchAndWaitAll()`, whatever their names. It also checks the
`retry` and `unlimitedRetryCheckInternet` the action inherits from its superclasses. Not
reported in tests.

The rule only reports when the action's class is known. With
[type information](#type-information), that's whenever the action's type is a specific
action class. Without it, the action must be created with `new` (in the call, or in a
`const`), and its class must be declared in the same file. The array of `dispatchAndWaitAll`
can be written in the call or in a `const`, or, with type information, be any array or tuple
of actions.

---

### sequential-deadlock

An error for a sequential action (`sequential = true`) that waits for another action of the
same queue. A sequential action holds its queue until it finishes, from `before` to `after`.
This check prevents a deadlock that would leave both actions and every later action in the
queue waiting forever.

```ts
class Parent extends Action {
  sequential = true;
  async reduce() {
    await this.dispatchAndWait(new Child()); // Error: Child also uses the queue.
    this.dispatch(new Child());              // OK: Child runs after Parent finishes.
    return null;
  }
}

class Child extends Action {
  sequential = true;
  ...
}
```

It checks waits with `dispatchAndWait`, `dispatchAndWaitAll`, `waitAllActions`,
`waitActionType` and `waitAllActionTypes` (like `this.dispatchAndWait(...)` or
`this.store.dispatchAndWaitAll(...)`) that are awaited or returned, in the action's own methods
(not in closures). Waiting for the action's own class with `waitActionType` or
`waitAllActionTypes` is not reported, since Kiss throws (or ignores it) instead of waiting.

Two actions use the same queue when neither overrides `sequentialKeyParams()` (the key is then
`null`), when both return the same literal (like `'saves'` or `1`), or when both return the
same class (like `this.constructor`, in the same concrete class). Keys that depend on fields
are not checked. `sequential` and `sequentialKeyParams()` inherited from superclasses count
too. Without [type information](#type-information), the classes (and their superclasses) must
be declared in the same file, and the waited action must be created with `new` (in the call,
or in a `const`). Also reported in tests.

Quick fix (suggestion): use `dispatch` instead of `dispatchAndWait` (or `dispatchAll` instead
of `dispatchAndWaitAll`), when the result is not used.

---

### wait-fail-never-matches

A warning for `isWaiting` or `useIsWaiting` with a sync action. Outside the action itself,
it's always `false`, since a sync action finishes during its dispatch, before anything can
wait for it. This check helps you avoid loading indicators that can never appear.

```ts
class Increment extends Action {
  reduce() { return this.state.add(1); }
}

const isWaiting = useIsWaiting(Increment);    // Warning
const isWaiting = useIsWaiting(LoadUser);     // OK, if `LoadUser` is async
const isFailed = useIsFailed(Increment);      // OK, sync actions can fail
const isLoading = useIsWaiting([LoadUser, Increment]); // Warning, in `Increment`
```

An action is sync when its `reduce` and `before` are sync, and it doesn't set
`checkInternet`. Not reported inside the action's own class (where `isWaiting` is `true` while
the action runs), for abstract classes (`isWaiting` also matches their subclasses), for classes
that have subclasses, for actions that override `wrapReduce` or turn on `retry` or
`unlimitedRetryCheckInternet` (which may make them async), or in tests.

The action's class must be known. Without [type information](#type-information), it must
be declared in the same file, with its superclasses.

---

### wait-condition-without-timeout

A warning for `waitCondition`, `dispatchWhen` or `useDispatchWhen` with no timeout
(`{ timeoutMillis: 0 }`, a negative number, or `Infinity`), in code that is not a test. This
helps prevent abandoned conditions from running on every future state change.

```ts
store.dispatchWhen(new BuyStock('IBM'), (state) => state.price >= 100, { timeoutMillis: 0 });      // Warning
store.dispatchWhen(new BuyStock('IBM'), (state) => state.price >= 100, { timeoutMillis: 60_000 }); // OK
```

While a wait is pending, its condition runs on every state change. Both `store.reset()`
and `store.shutdown()` abort `waitCondition` and cancel pending `dispatchWhen` calls.
A wait without a timeout may never end. Use a timeout or put the logic in an action.

It checks the methods of the store, of `useStore()`, and of actions (like `this.waitCondition`),
and the function returned by `useDispatchWhen()`. Not reported in tests. With
[type information](#type-information), the object must be a Kiss store or action. Without it,
any object with these methods is checked, since the `timeoutMillis` option is specific to Kiss.

---

### prefer-class-state

Recommended severity: **warn**. Enabled in `kiss.configs.recommended`. Reports plain object
root state used by a Kiss store or action. Using a class consistently lets reducers rely on
the same state methods and getters throughout the app.

```ts
import {createStore} from 'kiss-for-react';

// Warning at PlainState in createStore: use a class for the root state.
type PlainState = {readonly count: number};
const plainStore = createStore<PlainState>({initialState: {count: 0}});

// Passes.
class State {
  constructor(readonly count = 0) {}
}
const classStore = createStore<State>({initialState: new State()});
```

See also: [`prefer-plain-object-state`](#prefer-plain-object-state), [`prefer-class-actions`](#prefer-class-actions), [`prefer-function-actions`](#prefer-function-actions).

### prefer-plain-object-state

Recommended severity: **warn**. This rule is **opt-in** and is not enabled in
`kiss.configs.recommended`. Reports class root state used by a Kiss store or action. Using
plain objects helps prevent object spread from silently dropping class methods during updates.

```ts
import {createStore} from 'kiss-for-react';

// Warning at State in createStore: use a plain object for the root state.
class State {
  constructor(readonly count = 0) {}
}
const classStore = createStore<State>({initialState: new State()});

// Passes.
type PlainState = {readonly count: number};
const plainStore = createStore<PlainState>({initialState: {count: 0}});
```

See also: [`prefer-class-state`](#prefer-class-state), [`prefer-class-actions`](#prefer-class-actions), [`prefer-function-actions`](#prefer-function-actions).

#### Choosing a state style

Enable **only one** of these rules. The recommended configuration selects classes.
To select plain objects, add this configuration after `kiss.configs.recommended`:

```ts
rules: {
  'kiss-for-react/prefer-class-state': 'off',
  'kiss-for-react/prefer-plain-object-state': 'warn',
}
```

These rules check the **root state**, not the values inside it. A plain object state
can contain class instances, and a class state can contain plain objects. The choice
of state style is separate from the choice of action style.

Both rules check explicit state types in `Store<State>`, `KissAction<State>`,
`createStore<State>()`, `new Store<State>()`, `configureActions<State>()`, and
`createAction<State, ...>()`. They also check `initialState` in store creation when
no state type is given. Warnings point to the state type or initial value at each use.
Named import aliases and namespace imports from `kiss-for-react` and
`kiss-for-react/server` are supported.

With TypeScript type information, the rules resolve imported state types and inferred
factory results. Without it, they resolve local classes, interfaces, type aliases,
object literals, and variables initialized with those values. Unknown types, generic
parameters, unions, intersections, primitive states, arrays, and built-in or library
classes are left alone. Re-exports of Kiss helpers through application modules are not
followed. Neither rule changes code automatically or offers conversion suggestions.

These rules do not replace `missing-state-class`: that rule requires `@stateClass`
on existing state classes and does not require the state to use classes.

### missing-type-name

Enable this rule if you use `ClassPersistor`. It checks that each detected state class has its
own stable name. This helps keep saved data readable after class names change during
refactoring or minification. The rule is **off by default**.

```js
export default defineConfig(
  kiss.configs.recommended,
  { rules: { 'kiss-for-react/missing-type-name': 'warn' } },
);
```

```ts
class TodoItem {
  static readonly typeName = 'TodoItem';

  constructor(readonly text: string) {}
}
```

If you use [decorators](#configuring-decorators), you can put `@stateClass('TodoItem')`
above the class instead of declaring the static field. The rule warns if you give
the class two different names. Plain `@stateClass` supplies no name.

Keep the same saved name when you rename a class. Give each subclass its own name.
If you use a static field on a base class, write `static readonly typeName: string = 'Base';`
so TypeScript lets subclasses use a different string.

With [type information](#type-information), the rule follows nested state classes
across files. It works without `@stateClass`. It checks the state classes it can
detect, even if you haven't added them to `classesToSerialize` yet. `ClassPersistor`
checks the actual names, including duplicates, when you create it.

### missing-state-class

This rule warns when a state class lacks the Kiss decorator or when a class outside the state
has it. This keeps the set of annotated classes consistent with the actual state model. The
rule accepts both `@stateClass` and `@stateClass('User')`. The named form also satisfies
[`missing-type-name`](#missing-type-name). A static field alone supplies a saved name but
leaves the class without a decorator.

The rule is **off by default**. It starts with the state types of stores and
actions and follows their fields and base classes. A decorator alone cannot
make a service or its fields part of that state.

```ts
import { createStore, stateClass } from 'kiss-for-react';

class User {                         // Warning: missing @stateClass
  constructor(public readonly name: string) {}
}

@stateClass
class State {
  constructor(public readonly user: User) {}
}

@stateClass('ApiClient')
class ApiClient {}                   // Warning: ApiClient is outside the state

createStore({ initialState: new State(new User('Mary')) });
```

Add `@stateClass` above `class User` and remove `@stateClass('ApiClient')` from
`class ApiClient`. Each detected state class needs
its own annotation, including nested classes and base classes. An annotation on a base class
does not satisfy the rule for a subclass. Imports with aliases, such as
`import { stateClass as state } from 'kiss-for-react'` and `@state`, are accepted, as are
namespace imports such as `@kiss.stateClass`. A different decorator named `stateClass`
does not count.

Enable the rule after the recommended configuration:

```js
export default defineConfig(
  // Keep your existing TypeScript parser and type information configuration.
  kiss.configs.recommended,
  {
    rules: {
      'kiss-for-react/missing-state-class': 'warn',
    },
  },
);
```

With [type information](#type-information), the plugin follows the store and action state
types, nested field types, collections, unions, and base classes across the TypeScript
project. Without type information, the rule can only see the current file. Enable
type information if a store or action in another file uses the class.

If the rule cannot identify any store or action state, it accepts annotated
classes and still checks their nested classes for missing annotations. This lets
you check a model before you create the store. Classes from dependencies are
excluded. Interfaces and plain objects need no class annotations.

#### Configuring decorators

Kiss needs no extra build step. Your compiler must support decorator syntax.
If you use Babel or SWC, check which decorator format your project supports.

TypeScript 5 or later supports modern decorators by default. For legacy
decorators, use this setting in `tsconfig.json`.

```json
{
  "compilerOptions": {
    "experimentalDecorators": true
  }
}
```

ESLint's `projectService: true` only enables type information for lint rules.
The rule offers no automatic fix because decorators may need compiler configuration.

---

### state-methods-must-be-sync

A warning, enabled by default, for asynchronous instance methods and function fields of state
classes. Keeping state methods synchronous and moving work such as network requests into
actions lets Kiss track progress and failures.

```ts
import { stateClass } from 'kiss-for-react';

@stateClass
class User {
  constructor(readonly name: string) {}

  async loadProfile() { /* ... */ }             // Warning.
  loadMore = async () => 'Mary';                // Warning.
  pending() { return Promise.resolve('Mary'); } // Warning with type information.
  withName(name: string) { return new User(name); } // OK.
  isNamed() { return this.name.length > 0; }        // OK.
  unchanged() { return this; }                      // OK.
}
```

The rule uses automatic state class detection and the optional `@stateClass` decorator.
No annotation is required. With [type information](#type-information), classes are found
across files, and methods, getters, and callable fields that return promises or other
thenables are reported even without `async`. A union that includes a promise is reported.
Without type information, only the `async` keyword is checked, including async generators.

Static methods and constructors are excluded. A nested async function does not cause a
warning merely because it is declared inside a synchronous method. An `any` or `unknown`
return type does not establish that the method is asynchronous. The rule does not prove
purity or require methods to return new instances. Queries and unchanged `this` returns
are allowed. Use [`no-state-mutation`](#no-state-mutation) to detect changes to existing state.

No automatic fix is offered: removing `async` or moving work to an action can change behavior.

---

### state-class-must-be-immutable

A warning for a field of a state class that is not `readonly`. Marking fields `readonly` lets
TypeScript catch assignments that bypass change detection. Kiss compares states by identity
(`===`), so changing a field in place doesn't re-render the components, and the change isn't
persisted. Create a new state instead.

```ts
class State {
  count: number;                         // Warning
  readonly name: string;                 // OK
  constructor(public age: number) {}     // Warning
  constructor(readonly age: number) {}   // OK
}
```

A state class is a class annotated with the optional `@stateClass` decorator, the
`State` of a `KissAction<State>`, `Store<State>` or
`createStore<State>`, and the classes it contains: the types of its fields (also inside
arrays, maps, sets and unions, like `readonly User[]` or `Settings | null`), and their
superclasses. Static fields, getters and methods are not reported.

Without [type information](#type-information), only the state classes declared in the same
file as the action or store are found. With it, they are found in all files of the project.

Quick fix (automatic): add `readonly`. Not offered when the same file assigns the field outside
the constructor, since the code would no longer compile.

---

### prefer-readonly-collections

A warning for a field of a state class whose type is a mutable array, `Map` or `Set`. Readonly
collection types let TypeScript prevent in-place changes that would leave components showing
stale data.

```ts
class State {
  readonly users: User[];                       // Warning
  readonly users: readonly User[];              // OK
  readonly ids: Set<string>;                    // Warning
  readonly ids: ReadonlySet<string>;            // OK
  readonly byId: Map<string, User>;             // Warning
  readonly byId: ReadonlyMap<string, User>;     // OK
}
```

Only the declared type of the field is checked (and the members of a union, like
`User[] | null`), not its type arguments. Fields without a declared type are not checked.
Not reported in tests. See
[`state-class-must-be-immutable`](#state-class-must-be-immutable) for which classes are state
classes. Without [type information](#type-information), only the state classes declared in
the same file as the action or store are found.

Quick fix (suggestion): change the type to `readonly T[]`, `ReadonlyArray<T>`, `ReadonlyMap`
or `ReadonlySet`. The code that changes the collection in place then no longer compiles, which
shows where to fix it.

---

### non-state-object-in-state

A warning for a field of a state class that holds an object that is not state. Keeping state
limited to data that Kiss can compare, save and restore helps prevent persistence failures.

```ts
class State {
  readonly user: Promise<User> | null;              // Warning
  readonly timer: NodeJS.Timeout | null;            // Warning
  readonly input: RefObject<HTMLInputElement>;      // Warning
  readonly user: User | null;                       // OK
  readonly format: (user: User) => string;          // OK
}
```

Reported for:

* A `Promise` (or `PromiseLike`), a Node timer (`NodeJS.Timeout`, `NodeJS.Timer` or
  `NodeJS.Immediate`), an `AbortController`, an `AbortSignal`, a `WebSocket`, an `EventSource`,
  a `Worker` or a `SharedWorker`. Keep these outside the state, in a store prop:
  `this.setProp(key, value)` in the action that creates them, and `disposeProp` to close them.
* A DOM node (`Node`, `Element`, `HTMLElement` and its subtypes), a React ref (`RefObject`,
  `MutableRefObject`), or a React element (`ReactElement`, `ReactNode`, `ReactPortal`,
  `JSX.Element`). Keep these in the component.

Subclasses, union members and type arguments are checked too, like `Promise<User>[]` or
`ReadonlyMap<string, AbortController>`. Functions are fine. In the browser, a timer from
`setTimeout` is a `number`, which is fine. Needs [type information](#type-information).

---

### copy-missing-field

A warning for a `copy` (or `copyWith`) method of a state class that can't change some of the
fields. This check helps prevent copies from silently retaining outdated values for those
fields.

```ts
class State {
  constructor(readonly name: string, readonly age: number) {}

  copy({ name }: { name?: string }) {                   // Warning: `age` is missing.
    return new State(name ?? this.name, this.age);
  }

  copy({ name, age }: { name?: string, age?: number }) { // OK
    return new State(name ?? this.name, age ?? this.age);
  }
}
```

Only methods that create a new instance of the class (`new State(...)`) are checked. The
fields can be listed as a destructured object, an object type, or separate parameters with
the names of the fields. A `copy(changes: Partial<State>)` has all the fields, and methods
that use `...this` or `Object.assign` are not checked. Private fields are not required.
Methods like `withName(name)` are not checked, since they change one field on purpose.

Without [type information](#type-information), only the state classes declared in the same
file as the action or store are found, and only fields declared in the same file are known.

Quick fix (suggestion): add the missing fields to the parameters, and use them in the new
instance, so `this.age` becomes `age ?? this.age`. Only offered when the fields are listed as a
destructured object (with an object type) or as separate parameters, the method creates one
instance, which uses each missing field once (as `this.field`), and the fields are declared in
the class, not optional, with a type that can't be `null` or `undefined` (and is not `any` or
`unknown`).

---

### copy-missing-constructor-argument

A warning when a state class's `copy()` or `copyWith()` omits a constructor argument
for an optional field or a field with a default value. TypeScript accepts the call,
but the copy can lose the current value.

```ts
class State {
  constructor(readonly name: string, readonly active = false) {}

  copy(changes: Partial<State>) {
    return new State(changes.name ?? this.name); // Warning: active resets to false.
  }
}
```

Even `new State('Mary', true).copy({ name: 'John' })` resets `active` to `false`.
Pass both values to preserve the fields that the caller didn't change.

```ts
return new State(changes.name ?? this.name, changes.active ?? this.active);
```

[`copy-missing-field`](#copy-missing-field) checks which fields callers can supply.
This rule checks the arguments in `return new State(...)`, including either branch
of a conditional expression. It checks fields declared as constructor parameter
properties, such as `readonly active = false` or `readonly email?: string`.
It skips private fields, overloaded constructors and calls with spread arguments.
It doesn't check the values of arguments or follow local variables or helper calls.

---

### event-name-suffix

A warning for an event field (of type `Evt` or `EvtState`) whose name doesn't end with `Evt`.
The suffix helps readers distinguish one-time events from values they can read repeatedly.

```ts
class State {
  readonly scrollToTop: Evt;             // Warning: name it `scrollToTopEvt`.
  readonly changeTextEvent: Evt<string>; // Warning: name it `changeTextEvt`.
  readonly scrollToTopEvt: Evt;          // OK
}
```

A field is an event if its declared type is `Evt` or `EvtState` (or a union with one of them),
or, without a declared type, if its initializer is `new Evt(...)`, `Evt.spent()`, or the same
with `EvtState`. Reported in any class, not only state classes, since an event field is always
meant for the state. Not reported in tests.

No quick fix: renaming the field needs all its usages.

---

### event-not-spent-initially

A warning for a `new Evt()` or `new EvtState()` in the initial state. Starting with
`Evt.spent()` or `EvtState.spent()` prevents an event from firing unexpectedly when the first
component that uses it mounts.

```ts
class State {
  static initialState = new State(new Evt());     // Warning
  static initialState = new State(Evt.spent());   // OK
}
```

Checked in a static `initialState` (a property, getter or method) of any class, and in the
`initialState` given to `createStore`, `new Store` or `store.reset`. Not reported in tests.

Quick fix (suggestion): replace it with `Evt.spent()` (or `EvtState.spent()`), keeping the type
arguments, if any: `new Evt<string>('x')` becomes `Evt.spent<string>()`.

---

### missing-initial-state

An [opt-in](#turning-rules-on-and-off) warning for a store whose initial state is not the
static `initialState` of the state class. Sharing one definition helps prevent startup, tests
and resets from using different defaults.

```ts
class State {
  static initialState: State = new State({ todoList: TodoList.empty });
}

const store = createStore<State>({ initialState: new State(...) });     // Warning
const store = createStore<State>({ initialState: State.initialState }); // OK
```

Reported when the state class has no static `initialState` (a property, getter or method),
or when the store calls its constructor directly. Checks `createStore` and `new Store`. Not
reported for states that are not classes, like `createStore<number>` or a plain object, or in
tests.

Without [type information](#type-information), the static `initialState` is only known when
the state class is declared in the same file. Otherwise, only a direct call of the constructor
is reported.

Quick fix (suggestion): replace the constructor call with `State.initialState` (or
`State.initialState()`, if it's a method). Only offered when the state class has it. Without
type information, the state class (and its superclasses) must be declared in the same file.

---

### route-in-state

An opt-in warning for a field of a state class named `currentRoute`, `routeName`,
`currentPath`, `pathname` or `location`. Get the current route from your router instead, like
React Router's `useLocation()`. This prevents a second copy of the route from falling out of
sync with the router.

```ts
class State {
  readonly pathname: string;   // Warning
}

const { pathname } = useLocation(); // OK
```

It's opt-in, since it only looks at the name of the field. Not reported in tests. See
[`state-class-must-be-immutable`](#state-class-must-be-immutable) for which classes are state
classes. Without [type information](#type-information), only the state classes declared in
the same file as the action or store are found.

To turn it on:

```js
rules: {
  'kiss-for-react/route-in-state': 'warn',
},
```

---

### user-exception-outside-action

A warning for a `UserException` thrown where Kiss can't catch it: in a component, in a hook,
in an arrow function, function expression or object method inside them (like an event handler
or an effect), or in the `after` method of an action. Kiss only shows a `UserException` to the
user when it's thrown from the `before` or `reduce` of an action. This check helps prevent a
failed operation from leaving the user without an explanation.

```tsx
const dispatch = useDispatch();

<button onClick={() => { throw new UserException('Invalid'); }} />       // Warning
<button onClick={() => dispatch(new UserExceptionAction('Invalid'))} />  // OK
```

A component is a function named with an uppercase first letter that has JSX or calls a hook,
and a hook is a function named `useX`. Only `UserException` imported from `kiss-for-react`
is checked. Not reported: throws in the `before`, `reduce` or `wrapError` of an action, throws
in other functions, including `function` declarations inside a component or hook (they may be
called from an action), and throws caught by a `try` in the same function.

Quick fix (suggestion): dispatch a `UserExceptionAction` instead, followed by `return;` (since
a `throw` stops the function). It's offered in the `after` method (with `this.dispatch`), and
in functions inside a component or hook that has a `dispatch` from `useDispatch()`. It's not
offered while rendering (dispatching there is wrong too), or when the `UserException` has
options other than its message, or when the function returns a value.

---

### user-exception-without-cause

A warning for a `UserException` that replaces another error, without keeping it as its
`hardCause`. Keeping the cause lets your `errorObserver` log the original failure while the
user sees a friendly message.

```ts
try {
  return this.state.copy({ count: parseNumber(text) });
} catch (error) {
  throw new UserException('Please enter a valid number');                       // Warning
  throw new UserException('Please enter a valid number').withHardCause(error); // OK
}
```

It checks the `UserException`s created in a `catch` clause, in the `wrapError` of an action
or persistor, and in the store's `errorObserver`. Not reported: a `UserException` with the
`hardCause` option, or with a method called on it (like `.withHardCause(error)`), or stored in
a variable. Also not reported when the error is ignored on purpose: a `catch` without a
parameter, or a parameter whose name starts with `_`. Not reported in tests.

Quick fix (automatic): add `.withHardCause(error)`.

---

### throw-in-error-observer

A warning for a `throw` in the store's `errorObserver`. Kiss treats thrown and returned errors
alike. Returning the error makes an intentional replacement easy to distinguish from a bug in
the observer.

```ts
createStore<State>({
  errorObserver: ({ error }) => {
    throw new UserException('Failed').withHardCause(error);  // Warning
    return new UserException('Failed').withHardCause(error); // OK
  },
});
```

It checks the `errorObserver` given to `createStore` or `new Store`, also when it's a
function declared in the same file. Not reported: throws caught by a `try` in
`errorObserver`, throws in functions declared inside it, and throws in an `async` or generator
`errorObserver`.

Quick fix (automatic): change `throw` to `return`. Not offered when `errorObserver` declares
a return type (other than `any` or `unknown`), since the returned error may not match it.

---

### error-observer-without-environment

An opt-in warning for a store created with an `errorObserver`, but no `env`. Passing the
environment lets the observer handle errors differently in production, staging and tests, for
example to keep test failures out of production error reports.

```ts
createStore<State>({
  initialState: State.initialState,
  env: Environment.production, // Without it: Warning
  errorObserver: ({ error, store }) => {
    if (store.env === Environment.production) monitoring.send(error);
    return error;
  },
});
```

It checks `createStore` and `new Store`. Not reported in tests, nor when the options are
spread from another object (`{ ...options, errorObserver }`), which may have the environment.

To turn it on:

```js
rules: {
  'kiss-for-react/error-observer-without-environment': 'warn',
},
```

---

### expect-without-waiting

A warning, in tests, for `store.dispatch(...)` of an async action, followed by an `expect`
that reads `store.state`, without waiting in between. This prevents assertions from passing or
failing based on the state before the action finishes.

```ts
store.dispatch(new LoadUser());                // Warning
expect(store.state.user.name).toBe('Mary');

await store.dispatchAndWait(new LoadUser());   // OK
expect(store.state.user.name).toBe('Mary');
```

The `expect` must be in the same block, after the dispatch. Any `await` between them counts as
waiting. Not reported when the test later waits and checks `store.state` again, since then the
first `expect` checks the state while the action runs, on purpose:

```ts
store.dispatch(new LoadUser());
expect(store.state.isLoading).toBe(true);      // OK
await store.waitCondition((state) => !state.isLoading, { timeoutMillis: 1000 });
expect(store.state.user.name).toBe('Mary');
```

Only reported in tests. An action is async if its `reduce` or `before` returns a promise (or it
sets `checkInternet`). Without [type information](#type-information), the action's class must be
declared in the same file.

Quick fix (automatic): use `await store.dispatchAndWait(...)`. If the test function is not
`async`, it's made `async`. There is no fix when the function can't be made `async`, for example
a helper function with a `void` return type.

---

### testing-feature-in-production

A warning for Kiss features meant for tests, used in code that is not a test. This helps
prevent production code from replacing real actions, retaining every state change or waiting
indefinitely.

```ts
store.mocks.add(LoadUser, () => null);   // Warning
store.record.start();                    // Warning
await store.waitActionType(LoadUser);    // Warning
await store.waitAllActions([]);          // Warning: waits for all actions.

await store.waitAllActions([action]);    // OK
await store.dispatchAndWait(action);     // OK
```

The features are `store.mocks`, `store.record`, the wait methods `waitActionType`,
`waitAllActionTypes`, `waitAnyActionTypeFinishes` and `waitActionCondition`, and
`waitAllActions` with no actions. In production, pass the specific actions you just
dispatched to `waitAllActions`. `mocks` replaces the actions
you dispatch, and `record` records every state change. Waiting for actions that other code
dispatches, or for all actions, can easily deadlock. The wait methods are also checked in the
store returned by `useStore()`, and in actions, like `this.waitActionType(...)`.

Kiss uses `@visibleForTesting` in JSDoc to mark APIs intended for tests. This rule checks
the Kiss features listed here by name, so it works without reading JSDoc tags.

It also reports simulating the internet connection, which makes the actions that use
`checkInternet` ignore the real connection: setting `store.forceInternetOnOffSimulation`, and
an `internetOnOffSimulation` getter in an action that returns `true` or `false`:

```ts
store.forceInternetOnOffSimulation = () => false;  // Warning

class LoadPrices extends Action {
  checkInternet = { dialog: true };
  get internetOnOffSimulation() { return false; }  // Warning
  ...
}
```

Reading `store.forceInternetOnOffSimulation`, and getters that return `null` or a value that
is not a literal, are not reported.

Not reported in tests. The store must clearly be a Kiss store. With
[type information](#type-information), its type tells. Without it, the store must be created in
the same file, with `createStore` or `new Store`, or come from `useStore()`.

---

### action-status-details-in-production

A warning for `hasFinishedMethodBefore`, `hasFinishedMethodReduce` or `hasFinishedMethodAfter`
of an action's status, in code that is not a test. They are meant for tests and debugging.
This check helps prevent the app from treating a completed reducer as proof that the whole
action succeeded. In the app, use `isCompleted`, `isCompletedOk` or `isCompletedFailed`.

```ts
if (action.status.hasFinishedMethodReduce) ...   // Warning
if (action.status.isCompletedOk) ...             // OK
```

Destructuring, like `const { hasFinishedMethodReduce } = action.status`, is also reported.
Not reported in tests. With [type information](#type-information), any `ActionStatus` is
checked. Without it, only `something.status`, and the status returned by
`await dispatchAndWait(...)`.

Quick fix (automatic): replace `hasFinishedMethodAfter` with `isCompleted`, which has the same
value. Not offered when destructuring.

---

### debug-observer-in-release

A warning for debug tools given to the store without a check for the environment. This avoids
the cost of logging every action, state change or persistence call in production.

- `PersistorPrinterDecorator`, which prints all persistence calls. It's reported wherever it's
  created, even if not given to the store.
- An `actionObserver` or `stateObserver` that only prints to the console (`console.log`,
  `console.info` or `console.debug`).

```ts
createStore<State>({ persistor: new PersistorPrinterDecorator(persistor) });            // Warning
createStore<State>({ persistor: isDev ? new PersistorPrinterDecorator(persistor) : persistor }); // OK

createStore<State>({ actionObserver: (action) => console.log(action) });                // Warning
createStore<State>({ actionObserver: isDev ? (action) => console.log(action) : undefined }); // OK
```

Not reported inside an `if`, a conditional expression (`a ? b : c`), a `switch`, or the right
side of `&&`, `||` and `??`. Observers that do anything else, besides printing, are not
reported. Not reported in tests.

Quick fixes (suggestions): remove the `PersistorPrinterDecorator`, keeping the persistor it
decorates, or remove the observer.

---

### action-name-ends-with-action

An opt-in warning for an action whose name doesn't end with `Action`. The `Action` suffix
makes actions easy to recognize alongside other classes and functions.

```ts
class LoadUser extends Action { ... }        // Warning
class LoadUser_Action extends Action { ... } // Warning
class LoadUserAction extends Action { ... }  // OK
```

There are 3 ways to name actions, and one rule for each. Turn on only one of them:

| Rule                                                                                  | Example           |
|---------------------------------------------------------------------------------------|-------------------|
| [`action-name-ends-with-action`](#action-name-ends-with-action)                       | `LoadUserAction`  |
| [`action-name-ends-with-underscore-action`](#action-name-ends-with-underscore-action) | `LoadUser_Action` |
| [`action-name-without-action`](#action-name-without-action)                           | `LoadUser`        |

Only actions that can be dispatched are checked. Abstract classes, like the base action, are
not. Without [type information](#type-information), a class is an action if it declares
`reduce`, or inherits it from a class of the same file, or extends `OptimisticCommand`,
`OptimisticSync`, `OptimisticSyncWithPush`, `ServerPush` or `LoadPages`. With it, any class
that extends
`KissAction` is an action. Class expressions, like
`const LoadUser = class extends Action { ... }`, `declare class` and declaration files
(`.d.ts`) are not checked.

Quick fix (suggestion): rename the action, like `LoadUser` to `LoadUserAction`, in the
whole file. ESLint can only change the current file, so it's not offered when the action is
exported. In that case, use your IDE's rename refactoring, which also renames it in the
other files. It's also not offered when the new name is already used in the file.

---

### action-name-ends-with-underscore-action

An opt-in warning for an action whose name doesn't end with `_Action`. The distinctive
`_Action` suffix makes it easy to search for actions across the project.

```ts
class LoadUser extends Action { ... }        // Warning
class LoadUserAction extends Action { ... }  // Warning
class LoadUser_Action extends Action { ... } // OK
```

There are 3 ways to name actions, and one rule for each. Turn on only one of them:

| Rule                                                                                  | Example           |
|---------------------------------------------------------------------------------------|-------------------|
| [`action-name-ends-with-action`](#action-name-ends-with-action)                       | `LoadUserAction`  |
| [`action-name-ends-with-underscore-action`](#action-name-ends-with-underscore-action) | `LoadUser_Action` |
| [`action-name-without-action`](#action-name-without-action)                           | `LoadUser`        |

Only actions that can be dispatched are checked. Abstract classes, like the base action, are
not. Without [type information](#type-information), a class is an action if it declares
`reduce`, or inherits it from a class of the same file, or extends `OptimisticCommand`,
`OptimisticSync`, `OptimisticSyncWithPush`, `ServerPush` or `LoadPages`. With it, any class
that extends
`KissAction` is an action. Class expressions, like
`const LoadUser = class extends Action { ... }`, `declare class` and declaration files
(`.d.ts`) are not checked.

Quick fix (suggestion): rename the action, like `LoadUser` to `LoadUser_Action`, in the
whole file. ESLint can only change the current file, so it's not offered when the action is
exported. In that case, use your IDE's rename refactoring, which also renames it in the
other files. It's also not offered when the new name is already used in the file.

---

### action-name-without-action

An opt-in warning for an action whose name ends with `Action`. Omitting the suffix keeps
dispatch calls concise and consistent, as in `dispatch(new LoadUser())`.

```ts
class LoadUserAction extends Action { ... }  // Warning
class LoadUser_Action extends Action { ... } // Warning
class LoadUser extends Action { ... }        // OK
```

There are 3 ways to name actions, and one rule for each. Turn on only one of them:

| Rule                                                                                  | Example           |
|---------------------------------------------------------------------------------------|-------------------|
| [`action-name-ends-with-action`](#action-name-ends-with-action)                       | `LoadUserAction`  |
| [`action-name-ends-with-underscore-action`](#action-name-ends-with-underscore-action) | `LoadUser_Action` |
| [`action-name-without-action`](#action-name-without-action)                           | `LoadUser`        |

Names that only contain `Action` elsewhere, like `ActionLog`, are fine.

Only actions that can be dispatched are checked. Abstract classes, like the base action, are
not. Without [type information](#type-information), a class is an action if it declares
`reduce`, or inherits it from a class of the same file, or extends `OptimisticCommand`,
`OptimisticSync`, `OptimisticSyncWithPush`, `ServerPush` or `LoadPages`. With it, any class
that extends
`KissAction` is an action. Class expressions, like
`const LoadUser = class extends Action { ... }`, `declare class` and declaration files
(`.d.ts`) are not checked.

Quick fix (suggestion): rename the action, like `LoadUserAction` to `LoadUser`, in the
whole file. ESLint can only change the current file, so it's not offered when the action is
exported. In that case, use your IDE's rename refactoring, which also renames it in the
other files. It's also not offered when the new name is already used in the file, or is a
global, like `Error` for `ErrorAction`.

---

### action-file-name-ends-with-action

An opt-in warning for a file that declares actions, but whose name doesn't end with `Action`.
The suffix keeps files like `UserAction.ts` near related files like `User.ts` in alphabetical
lists.

```ts
// LoadUser.ts
class LoadUser extends Action { ... } // Warning: rename the file to `LoadUserAction.ts`.
```

There are 2 ways to name the files that declare actions, and one rule for each. Turn on
only one of them:

| Rule                                                                          | Examples                                                    |
|-------------------------------------------------------------------------------|-------------------------------------------------------------|
| [`action-file-name-ends-with-action`](#action-file-name-ends-with-action)     | `LoadUserAction.ts`, `load-user-action.ts`, `load_user_action.ts` |
| [`action-file-name-starts-with-action`](#action-file-name-starts-with-action) | `ACTION_LoadUser.ts`, `ACTION_load_user.ts`                 |

Any case style is fine, like `LoadUserAction.ts`, `loadUserAction.ts`, `load-user-action.ts`
or `load_user_action.ts`. A file with more than one action can have any name that follows
the style, like `user-actions.ts` (the plural `Actions` is also fine).

The warning is shown on the first action of the file. Files without actions, `index` files,
declaration files (`.d.ts`) and tests are not checked. Abstract classes, like the base action, don't count as actions.
With [type information](#type-information), it also finds actions that inherit `reduce` from
a class of another file.

There's no quick fix, because ESLint can't rename files. The message suggests a name, in the
case style of the current name. When the file has only one action, it's based on the action,
like `load-user-action.ts` for `LoadUser`. Rename the file with your IDE, which also updates
the imports.

---

### action-file-name-starts-with-action

An opt-in warning for a file that declares actions, but whose name doesn't start with
`ACTION_`. The prefix groups action files together in alphabetical lists so developers can
find them quickly.

```ts
// LoadUser.ts
class LoadUser extends Action { ... } // Warning: rename the file to `ACTION_LoadUser.ts`.
```

There are 2 ways to name the files that declare actions, and one rule for each. Turn on
only one of them:

| Rule                                                                          | Examples                                                    |
|-------------------------------------------------------------------------------|-------------------------------------------------------------|
| [`action-file-name-ends-with-action`](#action-file-name-ends-with-action)     | `LoadUserAction.ts`, `load-user-action.ts`, `load_user_action.ts` |
| [`action-file-name-starts-with-action`](#action-file-name-starts-with-action) | `ACTION_LoadUser.ts`, `ACTION_load_user.ts`                 |

Any case style is fine, like `ACTION_LoadUser.ts`, `ACTION_load_user.ts`,
`action-load-user.ts` or `actionLoadUser.ts`. A file with more than one action can have any
name that follows the style, like `ACTION_user.ts` (the plural `ACTIONS` is also fine).

The warning is shown on the first action of the file. Files without actions, `index` files,
declaration files (`.d.ts`) and tests are not checked. Abstract classes, like the base action, don't count as actions.
With [type information](#type-information), it also finds actions that inherit `reduce` from
a class of another file.

There's no quick fix, because ESLint can't rename files. The message suggests a name, in the
case style of the current name. When the file has only one action, it's based on the action,
like `ACTION_LoadUser.ts` for `LoadUser`. Rename the file with your IDE, which also updates
the imports.


## Function actions

Configure a helper once in an application module with `configureActions<State>()`,
or import `createAction` directly and annotate each factory return as `KissAction<State>`.
The plugin follows the returned helper, including renamed imports and namespace imports
from `kiss-for-react` and `kiss-for-react/server`. With type information, it follows
helpers and factories imported from other application files. Without type information,
recognition is limited to provable same-file relationships. An unrelated function named
`createAction` or `configureActions` is not treated as a Kiss helper.

The factory returns `KissAction<State>`, which does not reveal whether its reducer is
async. Rules inspect the factory's definition when source is available. If source is
unavailable, rules leave that classification unknown. Class actions retain their existing
checks and suggestions. See the [complete function-action examples](https://kissforreact.org/react/basics/function-actions).

### prefer-class-actions

Recommended severity: **warn**. Enabled in `kiss.configs.recommended`. Reports function action
definitions made with the Kiss `createAction` export or a helper returned by
`configureActions<State>()`. This keeps action definitions consistent in projects that use
classes.

```ts
import {configureActions, KissAction} from 'kiss-for-react';
const createAction = configureActions<number>();

// Warning: define this action as a class.
const Increment = (amount: number) => createAction({
  type: Increment,
  reduce(): number { return this.state + amount; },
});

// Passes prefer-class-actions.
class IncrementAction extends KissAction<number> {
  constructor(readonly amount: number) { super(); }
  reduce() { return this.state + this.amount; }
}
```

The rule recognizes arrow functions, function declarations, and function expressions.
It follows named imports, aliases, namespace imports, and locally configured helpers
from `kiss-for-react` and `kiss-for-react/server`. With TypeScript type information, it
also follows imported and re-exported helpers whose source the existing detection
helpers can resolve. Without type information, only relationships established in the
current file are checked. The action definition must be an object literal supplied
directly to the creator. Definitions stored in separate variables are not followed.

Each factory receives one warning, at its name when available. Calls to existing action
factories, dispatch calls, hooks, imports, and re-exports receive no style warning.
An ordinary factory that returns `new ExistingAction()` also passes.

See also: [`prefer-class-state`](#prefer-class-state), [`prefer-plain-object-state`](#prefer-plain-object-state), [`prefer-function-actions`](#prefer-function-actions).

### prefer-function-actions

Recommended severity: **warn**. This rule is **opt-in** and is not enabled in
`kiss.configs.recommended`. Reports concrete classes that directly extend the actual Kiss
`KissAction` export. This keeps ordinary actions in function form while allowing specialized
actions to use inheritance.

```ts
import {configureActions, KissAction} from 'kiss-for-react';
const createAction = configureActions<number>();

// Warning: define this action with createAction.
class IncrementAction extends KissAction<number> {
  constructor(readonly amount: number) { super(); }
  reduce() { return this.state + this.amount; }
}

// Passes prefer-function-actions.
const Increment = (amount: number) => createAction({
  type: Increment,
  reduce(): number { return this.state + amount; },
});
```

Class declarations and class expressions are checked once, at the class name or the
assigned variable name when available. Named imports, renamed imports, namespace imports,
and local constant aliases of `KissAction` are supported. With type information, the rule
also follows supported re-exports of `KissAction` through application modules. Without
type information, an imported application base cannot be resolved and is left alone.
An unrelated class named `KissAction`, or a class with a `reduce()` method, is not enough
to trigger a warning. Unknown origins are left alone.

The following classes are exempt:

- Abstract action classes.
- Actions that extend a custom application base class, including further subclasses.
  Function actions cannot use a base class or preserve its inherited behavior. Even an
  empty custom base is exempt; the rule does not attempt to prove conversion safety.
- `OptimisticCommand`, `OptimisticSync`, `OptimisticSyncWithPush`, `ServerPush`, and
  `LoadPages` actions, including their direct and indirect subclasses. These features
  require class inheritance.

A re-export or constant alias of `KissAction` is still the same class, so it does not
create a custom-base exception. Neither rule converts actions or checks their uses to
prove that a conversion would preserve behavior.

See also: [`prefer-class-state`](#prefer-class-state), [`prefer-plain-object-state`](#prefer-plain-object-state), [`prefer-class-actions`](#prefer-class-actions).

#### Choosing an action style

Enable **only one** of these two rules. To require class actions, use the recommended
configuration or add this configuration after it:

```ts
rules: {
  'kiss-for-react/prefer-class-actions': 'warn',
  'kiss-for-react/prefer-function-actions': 'off',
}
```

To require function actions, add this configuration after `kiss.configs.recommended`:

```ts
rules: {
  'kiss-for-react/prefer-class-actions': 'off',
  'kiss-for-react/prefer-function-actions': 'warn',
  'kiss-for-react/extend-base-action': 'off',
}
```

Disable `extend-base-action` for the function style because that rule recommends an
application base class. Function actions cannot extend an application base class.

Both style rules have **no automatic fix and no editor conversion suggestion**.
Changing styles can affect constructors, closures, `this`, return types, inheritance,
dispatch calls, hooks, public members, and action identity. Review those changes manually.

### function-action-return-types

Recommended severity: **warn**. Applies only to TypeScript function-action definitions.
Checking return types helps prevent circular type inference and preserves the types of custom
getters and setters. Require an explicit return type on:

- Every `reduce`, including methods, directly supplied functions, and arrow expressions.
- Every getter, including custom getters and `scopeKey`.
- `abortReduce`, `shouldRetry`, and `createPollingAction`.

Examples: `reduce(): State`, `async reduce(): AsyncReducer<State>`,
`get doubled(): number`, `abortReduce(state): boolean`,
`shouldRetry(error, attempt): boolean`, and `createPollingAction(): KissAction<State>`.
Callback arguments still infer their existing types. Ordinary helpers, `wrapReduce`,
setters, class actions, and JavaScript files have no annotation requirement.
Externally supplied callbacks are checked when their declarations can be inspected.

The factory return has a separate check based on the creator's actual origin:

| Creator | Factory return |
| --- | --- |
| Helper returned by `configureActions<State>()` | Infer the return. A redundant `: KissAction<State>` produces a warning. |
| Direct `createAction` export from Kiss | Require `: KissAction<State>`. A missing or invalid annotation produces a warning. |

```ts
import {configureActions, createAction as direct, type KissAction} from 'kiss-for-react';
type State = {count: number};
const createAction = configureActions<State>();
const Inferred = () => createAction({type: Inferred, reduce(): State {return this.state;}});
const Explicit = (): KissAction<State> => direct({type: Explicit, reduce(): State {return this.state;}});
```

Configuring one helper does not exempt a factory that uses the direct export in the same
file. Imported configured helpers need no local configuration. Typed analysis follows
aliases, namespace imports, re-exports, and equivalent imported action type aliases.
Without type information, detection is limited to verified same-file relationships.
The rule does not remove a different return annotation that changes the public contract.
Factory warnings do not remove the annotation requirements on definition members.

Other overridden callbacks receive a warning when their returned value depends on
`this`, directly or through a local constant. Examples include
`abortDispatch(): boolean`, `hasInternet(): Promise<boolean>`,
`discardQueueOnError(error): boolean`, `toString(): string`, and key methods
such as `nonReentrantKeyParams(): string`. This also covers lifecycle wrappers that
return a custom helper's result, such as `before(): Promise<void> { return this.prepare(); }`.
Ordinary custom helper methods can still infer their return types.

The rule reports explicit `any` return annotations and, with type information, aliases
that hide `any`. It also emits a Kiss inference diagnostic for circular factory or
member inference that syntax alone cannot resolve. Enable
`parserOptions.projectService: true` for this additional coverage and imported aliases.
No separate TypeScript lint rule is needed for those Kiss diagnostics. Without a
TypeScript program, the rule limits its checks to syntax and verified local references.
No speculative type annotation or removal is applied automatically.



These annotations prevent circular inference of custom members. Unannotated getters can
silently lose both their getter and setter types even under TypeScript strict mode.
The three additional callback requirements were verified separately against the full
implementation. The rule offers no speculative fix with `any`, `unknown`, or an
unverified state type. Consumers can change the severity as for other rules.

### function-action-definition

Recommended severity: **error**. Reports a `type` value that identifies a different factory,
and a supplied arrow callback that uses lexical `this`. This check helps prevent action
tracking errors and keeps callbacks from reading state through the wrong object. Use ordinary
methods when accessing the action receiver. Nested arrows inside an ordinary method can
capture that method's `this` normally. The rule does not insert `new`, `super`, or a base
class.

### Rule coverage for function actions

Each registered rule is listed below. “Shared” means that the rule checks calls, stores,
components, errors, or state use and supports function actions through those same checks.
“Definition/source” means that the rule also inspects the configured definition or factory
source. The class-only rules have no corresponding function-action declaration to check.

| Rule | Coverage |
| --- | --- |
| `action-file-name-ends-with-action` | Definition/source |
| `action-file-name-starts-with-action` | Definition/source |
| `action-name-ends-with-action` | Definition/source |
| `action-name-ends-with-underscore-action` | Definition/source |
| `action-name-without-action` | Definition/source |
| `action-status-details-in-production` | Shared |
| `after-throws` | Definition/source |
| `async-after` | Definition/source |
| `async-feature-in-sync-action` | Definition/source |
| `avoid-abort-dispatch` | Definition/source |
| `avoid-use-all-state` | Shared |
| `avoid-wrap-reduce` | Definition/source |
| `conditional-status-hook` | Shared |
| `copy-missing-field` | State-class-only by design; independent of action declaration |
| `copy-missing-constructor-argument` | State-class-only by design; independent of action declaration |
| `debug-observer-in-release` | Shared |
| `dependencies-cast-in-action` | Definition/source |
| `dispatch-and-wait-unlimited-retries` | Definition/source |
| `dispatch-before-store-ready` | Shared |
| `dispatch-in-effect` | Shared |
| `dispatch-in-render` | Shared |
| `no-fetch-in-component-or-hook` | Shared |
| `dispatch-same-action-twice` | Definition/source |
| `dispatch-sync-async-action` | Definition/source |
| `error-observer-without-environment` | Shared |
| `event-name-suffix` | State-class-only by design; independent of action declaration |
| `event-not-spent-initially` | Shared |
| `expect-without-waiting` | Shared |
| `extend-base-action` | Class-only by design: inheritance or specialized classes |
| `function-action-definition` | Definition/source |
| `function-action-return-types` | Definition/source |
| `incompatible-action-features` | Definition/source |
| `lifecycle-method-call` | Definition/source |
| `missing-initial-state` | Shared |
| `missing-key-params` | Definition/source |
| `prefer-class-state` | Root state uses; independent of action declaration |
| `prefer-plain-object-state` | Root state uses; independent of action declaration |
| `missing-type-name` | State-class-only by design; independent of action declaration |
| `missing-state-class` | State-class-only by design; independent of action declaration |
| `missing-super-in-override` | Class-only by design: inheritance or specialized classes |
| `new-values-in-use-object` | Shared |
| `no-new-object-in-use-select` | Shared |
| `no-state-mutation` | Definition/source |
| `non-state-object-in-state` | State-class-only by design; independent of action declaration |
| `polling-action-restarts-polling` | Definition/source |
| `polling-with-caveat` | Definition/source |
| `prefer-class-actions` | Definition/source |
| `prefer-function-actions` | Class-only: ordinary concrete actions without custom inheritance |
| `prefer-readonly-collections` | State-class-only by design; independent of action declaration |
| `prefer-return-null` | Definition/source |
| `prefer-state-parameter` | Definition/source |
| `reduce-without-await` | Definition/source |
| `retry-requires-async-reduce` | Definition/source |
| `retry-without-non-reentrant` | Definition/source |
| `route-in-state` | State-class-only by design; independent of action declaration |
| `sequential-deadlock` | Definition/source |
| `server-push-associated-action` | Class-only by design: inheritance or specialized classes |
| `stale-state-after-await` | Definition/source |
| `state-class-must-be-immutable` | State-class-only by design; independent of action declaration |
| `state-methods-must-be-sync` | State-class-only by design; independent of action declaration |
| `store-in-selector` | Shared |
| `store-state-in-render` | Shared |
| `testing-feature-in-production` | Definition/source |
| `then-on-dispatch-and-wait` | Shared |
| `throw-in-error-observer` | Shared |
| `user-exception-outside-action` | Definition/source |
| `user-exception-without-cause` | Definition/source |
| `wait-condition-without-timeout` | Shared |
| `wait-fail-never-matches` | Definition/source |
