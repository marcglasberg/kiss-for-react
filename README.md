<img src="https://kissforreact.org/img/KISS_outline.svg" alt="Kiss for React Image" width="150" />

## React state management for AI agents

Kiss helps AI agents stay on track, session after session, while spending fewer tokens.

* <img src="https://kissforreact.org/img/claude.svg" alt="Claude" width="20" height="20" align="top" /> [Read Claude's opinion about Kiss](https://kissforreact.org/react/getting-started/claude-opinion-kiss)
* <img src="https://kissforreact.org/img/openai-readme.svg" alt="OpenAI" width="20" height="20" align="top" /> [Read Codex's opinion about Kiss](https://kissforreact.org/react/getting-started/codex-opinion-kiss)

```bash
npm install kiss-for-react
```

## Complete docs → **[https://kissforreact.org](https://kissforreact.org)**

## Linter → **[eslint-plugin-kiss-for-react](https://www.npmjs.com/package/eslint-plugin-kiss-for-react)**

---

# Overview

## State

Your app **state** is a single immutable object.

You can use **plain objects** or **classes**, your choice.
Kiss works well with both:

```tsx
// PLAIN OBJECTS

type TodoItem = {
  readonly text: string;
  readonly completed: boolean;
};

type State = {
  readonly todos: readonly TodoItem[];
};

// Use it
const initialState: State = {
  todos: [
    { text: 'Buy milk', completed: false },
    { text: 'Walk the dog', completed: true },
  ],
};
```

```tsx
// CLASSES

class TodoItem {
  constructor(
    public readonly text: string,
    public readonly completed = false,
  ) {}
}

class State {
  constructor(public readonly todos: readonly TodoItem[]) {}
}

// Use it
const initialState = new State([
  new TodoItem('Buy milk'),
  new TodoItem('Walk the dog', true),
]);
```

React developers are generally more familiar with plain objects, and you can definitely
use them, but **I recommend classes** for two reasons.

* First, the AI agent now creates the code for you, so it doesn't matter anymore which one
  you are more familiar with.

* Second, classes let the agent put methods in the state itself.
  Keeping data and methods together helps the AI agent keep the code organized over time.

Methods can return a new state or a useful result.
Here, `copy` creates a new `State` and keeps the current list unless you supply a new one.
`addTodo` uses `copy` to add a task without changing the original list.

```tsx
class TodoItem {
  constructor( public readonly text: string, public readonly completed = false ) {}

  // Method returns a new state!
  toggleCompleted() { return new TodoItem(this.text, !this.completed); }
}

class State {
  constructor(public readonly todos: readonly TodoItem[]) {}

  copy(changes: Partial<State>) {
    return new State(changes.todos ?? this.todos);
  }

  addTodo(text: string) {
    return this.copy({ todos: [...this.todos, new TodoItem(text)] });
  }

  // Method returns a result!
  completedItems() { return this.todos.filter(todo => todo.completed); }
}
```

_Note: Plain objects can also have methods, but
the [Serializer](https://kissforreact.org/react/miscellaneous/serializer)
included with Kiss can only restore methods for classes.
For plain objects, it restores the data, but not the methods.
The linter can enforce your state style with
[`prefer-class-state`](eslint-plugin/README.md#prefer-class-state) or
[`prefer-plain-object-state`](eslint-plugin/README.md#prefer-plain-object-state)._

&nbsp;

## Store

The **store** holds the current state. Create it with the initial state from either
example:

```tsx
const store = createStore<State>({ initialState });
```

Use a `StoreProvider` to add the store to your component tree:

```tsx
function App() {
  return (
    <StoreProvider store={store}>
      <AppContent />
    </StoreProvider>
  );
};
```

[Learn more](https://kissforreact.org/react/basics/store-and-state)

&nbsp;

## Components use the state

The `useSelect` hook selects only the part of the state that your component needs.
The component re-renders only when that part changes.

```tsx
function TodoSummary() {

  const total = useSelect((st: State) => st.todos.length);
  const completed = useSelect((st: State) => st.completedItems().length);

  return <div>{completed} of {total} todos completed</div>;
}
```

The `useObject` hook also causes the component to re-render only when needed:

```tsx
function TodoSummary() {

  const state = useObject((st: State) => ({
    total: st.todos.length,
    completed: st.completedItems().length,
  }));

  return (
    <div>{state.completed} of {state.total} todos completed</div>
  );
}
```

[Learn more](https://kissforreact.org/react/basics/components-use-the-state)

&nbsp;

## Actions and reducers

An **action** is a named function with a **reducer**.

The reducer has access to the current state and returns a new state:

```tsx
// Action is a function
const AddTodoAction = (text: string) => createAction({
  type: AddTodoAction,

  reduce(): SyncReducer<State> {

    // The reducer has access to the current state
    return this.state.addTodo(text); // It returns a new state
  },
});
```

Actions can also be created with **classes**:

```tsx
// Action is a class
class AddTodoAction extends KissAction<State> {
  constructor(readonly text: string) { super(); }

  reduce() {

    // The reducer has access to the current state
    return this.state.addTodo(this.text); // It returns a new state
  }
}
```

[Learn more about the functional action style](https://kissforreact.org/react/basics/function-actions)
<br>
[Learn more about the class action style](https://kissforreact.org/react/basics/actions-and-reducers)

_Note: Both functions and classes work well for representing actions.
The linter can enforce your choice with
[`prefer-class-actions`](eslint-plugin/README.md#prefer-class-actions) or
[`prefer-function-actions`](eslint-plugin/README.md#prefer-function-actions).
Choose one style and use it consistently by enabling only one of these rules._

The following examples use classes because their syntax is a bit simpler.

&nbsp;

## Dispatch an action

The store's state is **immutable**.

The only way to change the store's state is by dispatching an **action**,
which runs the action's reducer to get a new state.
The new state replaces the current one, and components re-render.

```tsx
// Dispatch an action
dispatch(new AddTodoAction('Buy milk'));

// Dispatch multiple actions
dispatchAll([new AddTodoAction('Buy milk'), new AddTodoAction('Walk the dog')]);

// Dispatch an action and wait for it to finish
await dispatchAndWait(new AddTodoAction('Buy milk'));

// Dispatch multiple actions and wait for them to finish
await dispatchAndWaitAll([new AddTodoAction('Buy milk'), new AddTodoAction('Walk the dog')]);

// Dispatch an action when the state meets a condition
dispatchWhen(new AddTodoAction('Buy milk'), (state: State) => state.todos.length === 0);
```

[Learn more](https://kissforreact.org/react/basics/dispatching-actions)

&nbsp;

## Components can dispatch actions

Hooks for dispatching actions include `useDispatch`, `useDispatchAll`, `useDispatchWhen`,
etc.

```tsx
function AddTodoButton() {
  const dispatch = useDispatch();

  return (
    <Button onClick={() => dispatch(new AddTodoAction('Buy milk'))}>
      Add todo
    </Button>
  );
};
```

You can also get the store with `useStore` and dispatch actions directly:

```tsx
function AddTodoButton() {
  const store = useStore();

  return (
    <Button onClick={() => store.dispatch(new AddTodoAction('Buy milk'))}>
      Add todo
    </Button>
  );
};
```

Use `useStoreEffect` to dispatch actions in response to component and browser events.
All callbacks are optional. Use only the ones you need.

```tsx
useStoreEffect({
  deps: userId,

  // When the component mounts, load the information needed for this screen
  onMount: (store) => store.dispatch(new LoadTodosAction(userId)),

  // When userId changes, stop listening to the old user and load the new one
  onDepsChange: (store, oldUserId) => {
    store.dispatch(new StopListeningToTodosAction(oldUserId));
    store.dispatch(new LoadTodosAction(userId));
  },

  // When the component unmounts, clean up any resources used by this screen
  onUnmount: (store) => store.dispatch(new CleanTodoResourcesAction()),

  // When the user returns to the browser tab, refresh the todos
  onFocus: (store) => store.dispatch(new LoadTodosAction(userId)),

  // When the user leaves the browser tab, save any unfinished work
  onBlur: (store) => store.dispatch(new SaveDraftAction()),

  // When the internet connection comes back, refresh the todos
  onOnline: (store) => store.dispatch(new LoadTodosAction(userId)),

  // When the internet connection is lost, notify the user
  onOffline: (store) => store.dispatch(new ShowOfflineMessageAction()),
});
```

Components can also check focus with `useIsFocused()` and connectivity with
`useIsOnline()`. For example, use `useIsOnline()` to show an offline banner.

[Learn more](https://kissforreact.org/react/basics/hooks-to-dispatch-actions)

&nbsp;

## Actions can do asynchronous work

Actions can fetch data from the internet or do any other async work.
This example loads todos from `/api/todos` and converts them into `TodoItem` instances.
The reducer returns a function that updates the latest state with the loaded todos.

```tsx
export class LoadTodosAction extends KissAction<State> {

  async reduce() {
    const response = await fetch('/api/todos');
    const todos: { text: string; completed: boolean }[] = await response.json();
    return (state: State) => state.copy({
      todos: todos.map(todo => new TodoItem(todo.text, todo.completed)),
    });
  }
}
```

Later, we'll see how to provide services through the store's dependencies
and access them with `this.deps`:

```tsx
export class LoadTodosAction extends KissAction<State, Dependencies> {  

  async reduce() {
    const todos = await this.deps.loadTodos(); // Here!
    return (state: State) => state.copy({ todos });
  }
}
```

[Learn more](https://kissforreact.org/react/basics/actions-and-reducers#actions-can-do-asynchronous-work)

&nbsp;

## Actions can throw errors

If an error occurs, you can simply **throw it**. In this case, the action will not
change the state. Errors are caught globally and can be handled later in one central
place.

If you throw a `UserException` (a type provided by Kiss), a dialog or another UI element
opens automatically and shows the error message to the user.

```tsx
export class LoadNameAction extends KissAction<State, Dependencies> {

  async reduce() {
    const response = await this.deps.fetch('/api/user');
    if (!response.ok) throw new UserException('Failed to load.'); // Here!
    const user: { name: string } = await response.json();

    return (state: State) => state.copy({ name: user.name });
  }
}
```

[Learn more](https://kissforreact.org/react/basics/user-exceptions)

&nbsp;

## Components can react to actions

To show a spinner while an action is running, use `useIsWaiting(ActionType)`.

To show an error message inside the component, use `useIsFailed(ActionType)`.

```tsx
// Component
function TodoList() {

  const isWaiting = useIsWaiting(LoadTodosAction);
  const isFailed = useIsFailed(LoadTodosAction);
  const todos = useSelect((st: State) => st.todos);

  if (isWaiting) return <CircularProgress />;
  if (isFailed) return <p>Loading todos failed...</p>;
  return (
    <ul>
      {todos.map((todo, index) => <li key={index}>{todo.text}</li>)}
    </ul>
  );
}
```

The hook `useIsWaiting(LoadTodosAction)` above is true while **any**
`LoadTodosAction` runs.

Let's add an action that saves one todo item. Each todo row uses `useIsWaiting` to show a
spinner only while that item is being saved. The action and the hooks use the same
`TodoItem` instance as their `scopeKey`.

```tsx
// Action
export class SaveItemAction extends KissAction<State, Dependencies> {
  constructor(readonly todoItem: TodoItem) { super(); }

  // Here we set the scope key!
  get scopeKey(): TodoItem { return this.todoItem; }

  async reduce(): Promise<null> {
    const response = await this.deps.saveItem(this.todoItem);
    if (!response.ok) throw new UserException('Failed to save todo.');
    return null;
  }
}

// Component
function TodoList() {

  const isLoading = useIsWaiting(LoadTodosAction);
  const loadFailed = useIsFailed(LoadTodosAction);
  const todos = useSelect((st: State) => st.todos);

  if (isLoading) return <CircularProgress />;
  if (loadFailed) return <p>Loading todos failed...</p>;

  return (
    <ul>
      {todos.map(todoItem => (
        <ItemRow key={todoItem.text} todoItem={todoItem} />
      ))}
    </ul>
  );
}

// Component
function ItemRow({ todoItem }: { todoItem: TodoItem }) {

  // Here we check the scope key!
  const isSaving = useIsWaiting(SaveItemAction, { scopeKey: todoItem });
  const saveFailed = useIsFailed(SaveItemAction, { scopeKey: todoItem });
  const error = useExceptionFor(SaveItemAction, { scopeKey: todoItem });

  const dispatch = useDispatch();

  return (
    <li>
      {todoItem.text}
      {isSaving && <CircularProgress />}
      {error && <p>{error.message}</p>}
      {saveFailed && (
        <button onClick={() => dispatch(new SaveItemAction(todoItem))} disabled={isSaving}>
          Retry save
        </button>
      )}
    </li>
  );
}
```

Above, we use `useExceptionFor` to get the `UserException` thrown by the save action.
We then show its error message on the screen.

_Note: You could check several action types at once with an array, like
`useIsWaiting([LoadTodosAction, SaveItemAction])`._

[Learn more](https://kissforreact.org/react/basics/wait-fail-succeed)

### Suspense and error boundaries

If you prefer React's `<Suspense>` and error boundaries to `isWaiting`/`isFailed` checks,
use `useSuspense` instead. It suspends the component while the action runs, and throws the
error to the nearest error boundary if the action failed.

When `TodoList` mounts, `useStoreEffect` dispatches `LoadTodosAction`.
In `TodoListContent`, `useSuspense` suspends rendering while the action runs.

```tsx
function TodoListContent() {
  useSuspense(LoadTodosAction);
  const todos = useSelect((st: State) => st.todos);
  return (
    <ul>
      {todos.map((todo, index) => <li key={index}>{todo.text}</li>)}
    </ul>
  );
}

function TodoList() {
  useStoreEffect({
    onMount: (store) => store.dispatch(new LoadTodosAction()),
  });

  return (
    <ErrorBoundary fallback={<p>Loading failed.</p>}>
      <Suspense fallback={<Spinner />}>
        <TodoListContent />
      </Suspense>
    </ErrorBoundary>
  );
}
```

When the component needs the result of several actions, pass an array:
`useSuspense([LoadTodosAction, SaveItemAction])` suspends while an action of any of
the
types runs.

[Learn more](https://kissforreact.org/react/basics/wait-fail-succeed#suspense-and-error-boundaries)

&nbsp;

## Actions can send one-time events to the UI

Sometimes an action needs the UI to do something **once**, without changing the state.
For example:

* Scroll a list to the top
* Clear or focus an input
* Open a dialog

The UI keeps track of these things itself (DOM elements, refs, scroll positions).
They are not part of the global app state, so action reducers can't access them.

But you can put **events** (`Evt`) in the state, which actions can modify,
and then UI components can react to these events with `useEvent`:

```tsx
class State {
  constructor(    
    readonly scrollToTopEvt: Evt,          // A boolean event
    readonly changeTextEvt: Evt<string>,   // An event with a value
    readonly ...                       
  ) {}

  copy({ ... }) { return new State(...); }

  // Create the events as "spent"
  static initialState = new State(Evt.spent(), Evt.spent<string>(), ...);
}

// Dispatch this action to scroll the list to the top
export class ScrollToTopAction extends KissAction<State> {
  reduce() { return this.state.copy({ scrollToTopEvt: new Evt() }); }
}

// Dispatch this action to change the text in an input
export class ChangeTextAction extends KissAction<State, Dependencies> {
  async reduce() {
    const text = await this.deps.fetchText();
    return (state: State) => state.copy({ changeTextEvt: new Evt(text) });
  }
}

function Feed() {
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);  

  // Handle the event that scrolls the list, once per event
  useEvent((state: State) => state.scrollToTopEvt, 
    () => listRef.current?.scrollTo({ top: 0 })
  );

  // Handle the event that changes the input text, once per event
  useEvent((state: State) => state.changeTextEvt, 
    (text) => { inputRef.current!.value = text; }
  );
  ...
}
```

[Learn more](https://kissforreact.org/react/basics/events)

&nbsp;

## Actions can dispatch other actions

You can use `dispatchAndWait` to dispatch an action and wait for it to finish.

```tsx
class BuyAndShowBalanceAction extends KissAction<State> {

  async reduce() {

    // Wait for the purchase to finish before reading the balance.
    await this.dispatchAndWait(new BuyAction('IBM'));

    return (state: State) => state.copy({ msg: `Cash is ${state.cash}` });
  }
}
```

You can also dispatch actions in **parallel** and wait for them to finish:

```tsx
export class BuyAndSellAction extends KissAction<State> {

  async reduce() {

    // Dispatch and wait for both actions to finish
    await this.dispatchAndWaitAll([
      new BuyAction('IBM'),
      new SellAction('TSLA')
    ]);

    return (state: State) => state.copy({ msg: `Cash is ${state.cash}` });
  }
}
```

You can also use `waitCondition` to wait until the `state` meets a condition:

```tsx
export class SellForPriceAction extends KissAction<State, Dependencies> {
  constructor(readonly stock: string, readonly price: number) { super(); }

  async reduce() {

    // Wait until the stock price is higher than the limit price
    await this.waitCondition(
      (state) => state.stocks.getPrice(this.stock) >= this.price,
      { timeoutMillis: 0 } // No timeout.
    );

    // Only then post the sell order to the backend
    const amount = await this.deps.postSellOrder(this.stock);

    return (state: State) =>
      state.copy({
        stocks: state.stocks.setAmount(this.stock, amount),
      });
  }
}
```

[Learn more](https://kissforreact.org/react/basics/dispatching-actions#actions-can-dispatch-other-actions)

&nbsp;

## Add "features" to your actions

### NonReentrant

To prevent an action from running again while it is already running,
add the `nonReentrant` property to your action definition and set it to `true`.

```tsx
export class LoadNameAction extends KissAction<State> {
  nonReentrant = true;  // Here!

  async reduce() { ... }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#nonreentrant)

### Retry

To retry an action a few times with exponential backoff if it fails,
add the `retry` property to your action definition.

```tsx
export class LoadNameAction extends KissAction<State> {
  retry = {on: true};  // Here!

  async reduce() { ... }
}
```

Or you can specify the retry policy:

```tsx
export class LoadNameAction extends KissAction<State> {

  retry = {
    initialDelay: 350, // Delay in milliseconds before the first retry
    maxRetries: 3,     // Number of retries before stopping
    multiplier: 2,     // Factor used to increase the delay after each retry
    maxDelay: 5000,    // Maximum delay between retries, in milliseconds
  };

  async reduce() { ... }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#retry)

### CheckInternet

To check for an internet connection before running the action, add the `checkInternet`
property. If there is no internet connection, the action stops. You can also show a dialog
with the title "There is no Internet", and the message "Please, verify your connection".

```tsx
export class LoadPricesAction extends KissAction<State> {
  checkInternet = { dialog: true };  // Here!

  async reduce() { ... }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/internet-features#checkinternet)

### UnlimitedRetryCheckInternet

To keep trying an action until it succeeds, add the `unlimitedRetryCheckInternet`
property. If there is no internet, the action waits, and retries until there is.
It also retries if there is internet but the action fails.

```tsx
export class LoadPricesAction extends KissAction<State> {
  unlimitedRetryCheckInternet = true; // Here!

  async reduce() { ... }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/internet-features#unlimitedretrycheckinternet)

### Debounce

To limit how often an action runs in response to rapid input, add a `debounce` property
to your action definition. For example, when a user types into a search bar, debouncing
ensures
that not every keystroke triggers a server request. Instead, the action waits until the
user stops typing for a short time before running.

```tsx
export class SearchTextAction extends KissAction<State, Dependencies> {
  constructor(readonly searchTerm: string) { super(); }
  debounce = 300; // Milliseconds

  async reduce()  {
    const result = await this.deps.search(this.searchTerm);
    return (state: State) => state.copy({searchResult: result});
  }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#debounce)

### IgnoreOld

When the same action may be dispatched again before the previous one finishes (for
example, when the user switches tabs or filters quickly), a slow older request may finish
last, and overwrite the newer information. To prevent that, add the `ignoreOld` property
to your action definition.

You can optionally pass the action's `abortSignal` to `fetch` to cancel requests:

```tsx
export class LoadTabAction extends KissAction<State, Dependencies> {
  constructor(readonly tab: string) { super(); }
  ignoreOld = true; // Here!

  async reduce() {
    const response = await this.deps.fetch(`/api/items?tab=${this.tab}`, {
      signal: this.abortSignal,
    });
    if (!response.ok) throw new UserException('Failed to load items.');
    const items = await response.json();
    return (state: State) => state.copy({items});
  }
}
```

You can also check `this.isAborted` inside the reducer to know if the action was aborted.

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#ignoreold)

### Aborting actions

Call `store.abort(ActionType)` to abort all the actions of that type that are in
progress, for example, from a "Cancel" button, or when the component that started a
request unmounts.

```tsx
useStoreEffect({
  onMount: (store) => store.dispatch(new LoadUserAction(userId)),
  onUnmount: (store) => store.abort(LoadUserAction),
});
```

To abort the actions of several types, pass an array:
`store.abort([LoadUserAction, LoadPostsAction])`.

[Learn more](https://kissforreact.org/react/advanced-actions/aborting-actions)

### Throttle

To prevent an action from running too frequently, you can add a `throttle` property to
your action definition. The action then runs at most once per throttle period. If you
dispatch
it again during that period, the new dispatch is aborted. After the period ends, the next
dispatch runs, and starts a new period.

```tsx
export class LoadPricesAction extends KissAction<State, Dependencies> {
  throttle = 5000;  // Milliseconds

  async reduce()  {
    const result = await this.deps.loadPrices();
    return (state: State) => state.copy({prices: result});
  }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#throttle)

### Fresh

To avoid reloading the same information too often, add a `fresh` property to your action
definition. When the action runs, its result is considered fresh for that period of time,
and dispatching it again during that period is aborted. After the period ends,
the data is stale, and the next dispatch runs and starts a new period.

```tsx
export class LoadPricesAction extends KissAction<State, Dependencies> {
  fresh = 5000;  // Milliseconds

  async reduce()  {
    const result = await this.deps.loadPrices();
    return (state: State) => state.copy({prices: result});
  }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#fresh)

### Sequential

To make actions run one at a time, in the exact order they were dispatched, add the
`sequential` property to your action definition and set it to `true`. Each dispatched
action
waits until all the actions dispatched before it have finished.

```tsx
export class SaveItemAction extends KissAction<State, Dependencies> {
  constructor(readonly item: TodoItem) { super(); }
  sequential = true;  // Here!

  async reduce(): Promise<null> {
    await this.deps.saveItem(this.item);
    return null;
  }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#sequential)

### Polling

To periodically dispatch an action at a fixed interval, add a `poll` property to your
action class (usually from a constructor parameter), and provide `createPollingAction()`
to return the action each tick dispatches.

Dispatch it with `Poll.start` to run it right away and start polling, and with `Poll.stop`
to stop polling. Use `Poll.once` (the default) to run it once, without affecting the
polling.

```tsx
export class LoadPricesAction extends KissAction<State, Dependencies> {
  constructor(readonly poll = Poll.once) { super(); }

  pollInterval = 5000;  // Milliseconds
  createPollingAction() { return new LoadPricesAction(); }

  async reduce() {
    const result = await this.deps.loadPrices();
    return (state: State) => state.copy({prices: result});
  }
}

// Later
dispatch(new LoadPricesAction(Poll.start)); // Start polling.
dispatch(new LoadPricesAction(Poll.stop)); // Stop polling.
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#polling)

## Advanced Features

### OptimisticCommand

To provide instant feedback when an action sends a command to the server (like adding a
todo, or sending a message), extend `OptimisticCommand`. It changes the state immediately,
before the server confirms that the command succeeded.
If the command fails, the state is changed back, and the error is shown to the user.
It can also reload the value from the server.

[Learn more](https://kissforreact.org/react/advanced-actions/optimistic-features#optimisticcommand)

### OptimisticSync

For rapid toggles (like a "like" button), extend `OptimisticSync`. Every dispatch changes
the state immediately, but only one request per key is sent to the server at a time.
When the request finishes, if the state changed meanwhile, a follow-up request sends the
latest value, until the state stabilizes. This keeps the UI responsive, while minimizing
server load.

[Learn more](https://kissforreact.org/react/advanced-actions/optimistic-features#optimisticsync)

### OptimisticSyncWithPush and ServerPush

If your app also receives server pushes (WebSockets, Server-Sent Events, Firebase) that
may change the same values, and more than one device can change them, extend
`OptimisticSyncWithPush` instead of `OptimisticSync`, and apply the pushes with an action
that extends `ServerPush`. They track revisions, so that stale or out-of-order pushes are
ignored, local changes are not overwritten by older pushes, and the last write wins across
devices.

[Learn more](https://kissforreact.org/react/advanced-actions/optimistic-features#optimisticsyncwithpush-and-serverpush)

### LoadPages

To load a list page by page (a "load more" button, or an infinite scroll), extend
`LoadPages`.
It keeps the loaded pages in the state, in an immutable `Pages` value, and knows how to
load the next page, the previous page, the first page again, or all the loaded pages
again.

[Learn more](https://kissforreact.org/react/advanced-actions/paged-loading)

## Shutting down the store

Apps have long-lived things that are not state, and must not go in the state: intervals,
WebSockets, `EventSource`s, `AbortController`s, listeners etc.

Keep them in the store **props**, with `setProp`, and close them with `disposeProp`:

```tsx
// Start
export class StartClockAction extends KissAction<State> {

  reduce(): null {
    const interval = setInterval(() => this.dispatch(new Tick()), 1000);
    this.setProp('clock', interval, { dispose: clearInterval });
    return null;
  }
}

// Stop
export class StopClockAction extends KissAction<State> {

  reduce(): null {
    this.disposeProp('clock');
    return null;
  }
}
```

When the app finishes or a test ends, call `await store.shutdown()` to stop the store
permanently and release its resources.

[Learn more](https://kissforreact.org/react/miscellaneous/store-props)

&nbsp;

## Environment, dependencies and configuration

Each store creates its own services.

```tsx
enum Environment { production, staging, testing }

// Different dependencies are created for each environment
function createDependencies(
  store: Store<State, unknown, Environment, Config>
): Dependencies {
  if (store.env === Environment.production) return new DependenciesProduction();
  if (store.env === Environment.staging) return new DependenciesStaging();
  if (store.env === Environment.testing) return new FakeDependencies();
  throw new Error('Unsupported environment.');
}

// Inject env, config, and deps in the store
const store = createStore<State, Dependencies, Environment, Config>({
  initialState,
  env: Environment.production,
  config: () => new Config(),
  deps: createDependencies,
});
```

In tests, change only `env`. Each test gets its own fake services.

```tsx
const store = createStore<State, Dependencies, Environment, Config>({
  initialState,
  env: Environment.testing, // Here!
  config: () => new Config(),
  deps: createDependencies,
});
```

Actions can then have direct access to `this.env`, `this.deps` and `this.config`.

Components can also use `useEnv<Environment>()`, `useDeps<Dependencies>()` and
`useConfig<Config>()`.

[Learn more](https://kissforreact.org/react/miscellaneous/dependency-injection)

&nbsp;

## Persist the state

You can add a `persistor` to save the state to the local device disk.
It supports serialization of JavaScript objects **and** ES6 class instances.

```tsx
const store = createStore<State>({
  initialState,
  persistor: new MyPersistor(),
});

// Wait for the saved state to load, then start the app.
await store.ready();
store.dispatch(new InitAppAction());
```

[Learn more](https://kissforreact.org/react/miscellaneous/persistor)

&nbsp;

## Server-side rendering

Kiss supports server-side rendering with Node and Next.js, including both the App Router
and the Pages Router. Load the data on the server, render the page, and let the browser
continue with the same state.

* **Reuse your actions.** The same actions can load data on the server and in the browser.
* **Keep the first render consistent.** Kiss keeps the initial browser state in sync with
  the server-rendered HTML to avoid hydration mismatches.
* **Keep requests separate.** Each server request gets its own store and state.
* **Use streaming and server components.** Kiss works with React streaming and Next.js
  Server Components.

[Learn more](https://kissforreact.org/react/miscellaneous/server-side-rendering)

&nbsp;

## Testing your app is easy

Just dispatch actions and wait for them to finish.
Then verify the new state or check whether an error occurred.

```tsx
class State {
  constructor(
    public readonly items: readonly Item[],
    public readonly selectedItem: number,
  ) {}

  selectItem(id: number) {
    const item = this.items.find(item => item.id === id);
    if (item === undefined) throw new UserException('Item not found');
    return new State(this.items, item.id);
  }
}

test('Selecting an item', async () => {

  const store = createStore<State>({
    initialState: new State([{id: 1, text: 'A'}, {id: 2, text: 'B'}, {id: 3, text: 'C'}], -1)
  });

  // Should select item 2
  await store.dispatchAndWait(new SelectItemAction(2));
  expect(store.state.selectedItem).toBe(2);

  // Fail to select item 42
  let status = await store.dispatchAndWait(new SelectItemAction(42));
  expect(status.originalError).toBeInstanceOf(UserException);
});
```

[Learn more](https://kissforreact.org/react/testing/testing-the-app)

&nbsp;

## Advanced setup

If you are the team lead, you can set up the app's infrastructure in one central place,
so developers can focus on business logic.

You can define a base action to specify the types of the state, dependencies,
environment and configuration once for the entire app.

```tsx
export abstract class Action extends KissAction<State, Dependencies, Environment, Config> {}
```

Developers can then write:

```tsx
// Instead of `extends KissAction<State, Dependencies, Environment, Config>` 
class MyAction extends Action {
  ... 
}
```

For function actions, you can export a shared `createAction` function that provides
the same types.

```tsx
export const createAction = configureActions<State, Dependencies, Environment, Config>();
```

You can add a `stateObserver` to collect app metrics, an `actionObserver` to log
information to the console during development, and an `errorObserver` to log errors,
and to change them before they are handled.

```tsx
const store = createStore<State>({
  initialState,
  stateObserver: (action, prevState, newState, error, count) => { ... },
  actionObserver: (action, count, ini) => { ... },
  errorObserver: ({ error, originalError, action, store }) => { ... },
});
```

The `errorObserver` gets all errors thrown by your actions and persistor. It can log them,
swallow them, or return a `UserException` to show a message to the user in an error
dialog.

For example, here we convert the `FirestoreError` errors thrown by Firebase into
`UserException` errors, which automatically show a message to the user. Other errors are
logged, and swallowed in production:

```tsx
errorObserver: ({ error, action }) => {
  if (error instanceof FirestoreError)
    return new UserException('Error connecting to Firebase').withHardCause(error);

  if (error instanceof UserException) return error;

  Logger.error(`Got ${error} in ${action ?? 'the persistor'}.`);
  return inProduction() ? null : error;
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/errors-thrown-by-actions#error-observer)

&nbsp;

## Advanced action configuration

Shared state logic can live in state methods. Class actions can call these methods
and coordinate asynchronous work.

```tsx
class State {
  constructor(
    public readonly items: readonly Item[],
    public readonly selectedItem: number,
  ) {}

  selectItem(id: number) {
    const item = this.items.find(item => item.id === id);
    if (item === undefined) throw new UserException('Item not found');
    return new State(this.items, item.id);
  }
}

export class SelectItemAction extends KissAction<State> {
  constructor(readonly id: number) { super(); }

  reduce() {
    return this.state.selectItem(this.id);
  }
}
```

[Learn more](https://kissforreact.org/react/basics/actions-and-reducers)

&nbsp;

## More

* Complete docs: [https://kissforreact.org](https://kissforreact.org)

* [Kiss GitHub](https://github.com/marcglasberg/kiss-for-react)

* Created by [Marcelo Glasberg](https://glasberg.dev)
  ([GitHub](https://github.com/marcglasberg), [LinkedIn](https://www.linkedin.com/in/marcglasberg/))
