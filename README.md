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

## Store and state

The **store** holds all application **state**. Here are a few examples:

```tsx
// Your state is a plain JavaScript object
const store = createStore({initialState: {name: 'Mary', age: 25}});

// Your state is an instance of an ES6 class
class State { constructor(public name: string, public age: number){} }
const store = createStore<State>({initialState: new State('Mary', 25)});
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
function MyComponent() { 
  const name = useSelect((st: State) => st.name);   
  const age = useSelect((st: State) => st.age);
     
  return <div>{name} is {age} years old</div>;    
};
```

The `useObject` hook also causes the component to re-render only when needed:

```tsx
function MyComponent() {
 
  const state = useObject((st: State) => ({
    name: st.name,
    age: st.age,
  }));
       
  return <div>{state.name} is {state.age} years old</div>;    
};
```

[Learn more](https://kissforreact.org/react/basics/components-use-the-state)

&nbsp;

## Actions and reducers

An **action** is a class with its own **reducer** function.
This reducer has access to the current state and returns a new state.

```tsx
class Increment extends Action {

  reduce() { 
    // The reducer has access to the current state
    return this.state + 1; // It returns a new state 
  };
}
```

[Learn more](https://kissforreact.org/react/basics/actions-and-reducers)

&nbsp;

## Dispatch an action

The store's state is **immutable**.

The only way to change the store's state is by dispatching an **action**,
which runs the action's reducer to get a new state.
The new state replaces the current one, and components re-render.

```tsx
// Dispatch an action
store.dispatch(new Increment());

// Dispatch multiple actions
store.dispatchAll([new Increment(), new LoadText()]);

// Dispatch an action and wait for it to finish
await store.dispatchAndWait(new Increment());

// Dispatch multiple actions and wait for them to finish
await store.dispatchAndWaitAll([new Increment(), new LoadText()]);

// Dispatch an action when the state meets a condition
store.dispatchWhen(new LoadText(), (state) => state.count >= 3);
```

[Learn more](https://kissforreact.org/react/basics/dispatching-actions)

&nbsp;

## Components can dispatch actions

Hooks for dispatching actions include `useDispatch`, `useDispatchAll`, `useDispatchWhen`,
etc.

```tsx
function MyComponent() { 
  const dispatch = useDispatch();  

  return (
    <Button onClick={() => dispatch(new LoadText())}> 
      Click me! 
    </Button>
  );
};
```

You can also get the store with `useStore` and dispatch actions directly:

```tsx
function MyComponent() { 
  const store = useStore();  

  return (
    <Button onClick={() => store.dispatch(new LoadText())}> 
      Click me! 
    </Button>
  );
};
```

To dispatch actions when the component mounts, when some values change, and when it
unmounts, use `useStoreEffect` instead of a `useEffect`:

```tsx
useStoreEffect({
  deps: userId, // List the dependencies
  
  // Loads information needed for this screen
  onMount: (store) => store.dispatch(new LoadUser(userId)),
  
  // When the userId changes, stop listening to the old user and load the new one
  onDepsChange: (store, oldUserId) => {
    store.dispatch(new StopListening(oldUserId));
    store.dispatch(new LoadUser(userId));
  },
  
  // When the component unmounts, clean up any resources used by this screen
  onUnmount: (store) => store.dispatch(new CleanResources()),
});
```

There are also:

* `onFocus` to run an action when the user comes back to the browser tab.
* `onBlur` to run an action when the user leaves the browser tab.
* `onOnline` to run an action when the internet connection comes back.
* `onOffline` to run an action when the internet connection is lost.

```tsx
useStoreEffect({  
  onFocus: (store) => store.dispatch(new LoadPrices()),
  onOnline: (store) => store.dispatch(new LoadPrices()),
});
```

These are also available in components with `useIsFocused()` and `useIsOnline()`,
so that you can show an "offline" banner.

[Learn more](https://kissforreact.org/react/basics/hooks-to-dispatch-actions)

&nbsp;

## Actions can do asynchronous work

Actions can fetch data from the internet or do any other async work.

```tsx
const store = createStore<string>({initialState: ''});
```

```tsx
class LoadText extends Action {

  // This reducer returns a Promise
  async reduce() {

    // Download something from the internet
    let response = await fetch('https://dummyjson.com/todos/1');
    let text = await response.text(); 

    // Change the state with the downloaded information
    return (state: string) => text;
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
class LoadText extends Action {
  
  async reduce() {
    let response = await fetch("https://dummyjson.com/todos/random/1");
    if (!response.ok) throw new UserException("Failed to load.");    
    
    let text = await response.text();     
    return (state: string) => text;
  }
}
```

[Learn more](https://kissforreact.org/react/basics/user-exceptions)

&nbsp;

## Components can react to actions

To show a spinner while an asynchronous action is running, use `useIsWaiting(ActionType)`.

To show an error message inside the component, use `useIsFailed(ActionType)`.

```tsx
function MyComponent() {

  const isWaiting = useIsWaiting(LoadText); 
  const isFailed = useIsFailed(LoadText);  
  const state = useAllState<string>();  
  
  if (isWaiting) return <CircularProgress />
  if (isFailed) return <p>Loading failed...</p>;
  return <p>{state}</p>;
}
```

These hooks work per action class: `useIsWaiting(LoadUser)` is true while **any**
`LoadUser` runs. In a list where each row loads its own user,
give the action a `statusKey`, and pass the same key to the hooks,
so that each row sees only its own user:

```tsx
class LoadUser extends Action {
  constructor(readonly userId: string) { super(); }
  get statusKey() { return this.userId; }
  async reduce() { ... }
}

function UserRow({ userId }: { userId: string }) {
  const isWaiting = useIsWaiting(LoadUser, { statusKey: userId });
  const isFailed = useIsFailed(LoadUser, { statusKey: userId });
  ...
}
```

You can also pass an array to check several action types at once. For example, to show a
spinner while either `LoadUser` or `LoadPosts` is running, or an error message if either
has failed:

```tsx
const isLoading = useIsWaiting([LoadUser, LoadPosts]);
const isFailed = useIsFailed([LoadUser, LoadPosts]);
const error = useExceptionFor([LoadUser, LoadPosts]);
```

Note the `useExceptionFor` above returns the `UserException` thrown by `LoadUser` or by
`LoadPosts`. If no error happened, it returns `null`. You can then show this error message
in the screen.

[Learn more](https://kissforreact.org/react/basics/wait-fail-succeed)

### Suspense and error boundaries

If you prefer React's `<Suspense>` and error boundaries to `isWaiting`/`isFailed` checks,
use `useSuspense` instead. It suspends the component while the action runs, and throws the
error to the nearest error boundary if the action failed:

```tsx
function UserName({ userId }: { userId: string }) {
  useSuspense(LoadUser, { statusKey: userId });
  const user = useSelect((state: State) => state.users[userId]);
  return <p>{user.name}</p>;
}

function UserCard({ userId }: { userId: string }) {
  return (
    <ErrorBoundary fallback={<p>Loading failed.</p>}>
      <Suspense fallback={<Spinner />}>
        <UserName userId={userId} />
      </Suspense>
    </ErrorBoundary>
  );
}
```

When the component needs the result of several actions, pass an array:
`useSuspense([LoadUser, LoadPosts])` suspends while an action of any of the types runs.

[Learn more](https://kissforreact.org/react/basics/wait-fail-succeed#suspense-and-error-boundaries)

&nbsp;

## Actions can send events to the UI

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
    readonly messages: readonly Message[],
    readonly scrollToTopEvt: Evt,          // A boolean event.
    readonly changeTextEvt: Evt<string>,   // An event with a value.
  ) {}

  static initialState = new State([], Evt.spent(), Evt.spent());
}

// Dispatch this action to scroll the list to the top
class ScrollFeedToTop extends Action {
  reduce() { return this.state.copy({ scrollToTopEvt: new Evt() }); }
}

// Dispatch this action to change the text in an input
class ChangeText extends Action {
  async reduce() {
    const text = await api.fetchText();
    return (state: State) => state.copy({ changeTextEvt: new Evt(text) });
  }
}

function Feed() {
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  
  // The callbacks below run only once per event, with their values.
  
  // Handle the event that scrolls the list
  useEvent((state: State) => state.scrollToTopEvt, () => listRef.current?.scrollTo({ top: 0 }));
  
  // Handle the event that changes the input text
  useEvent((state: State) => state.changeTextEvt, (text) => { inputRef.current!.value = text; });
  ...
}
```

[Learn more](https://kissforreact.org/react/basics/events)

&nbsp;

## Actions can dispatch other actions

You can use `dispatchAndWait` to dispatch an action and wait for it to finish.

```tsx
class LoadTextAndIncrement extends Action {

  async reduce() {
  
    // Dispatch and wait for the action to finish   
    await this.dispatchAndWait(new LoadText());
    
    // Only then increment the state
    return (state: State) => state.copy({ count: state.count + 1 });  
  }
}
```

You can also dispatch actions in **parallel** and wait for them to finish:

```tsx
class BuyAndSell extends Action {

  async reduce() {  
    
    // Dispatch and wait for both actions to finish
    await this.dispatchAndWaitAll([
      new BuyAction('IBM'), 
      new SellAction('TSLA')
    ]);        

    return (state: State) => state.copy({ 
      message: `New cash balance is ${state.cash}` 
    });
  }
}
```

You can also use `waitCondition` to wait until the `state` meets a condition:

```tsx
class SellStockForPrice extends Action {
  constructor(public stock: string, public price: number) { super(); }

  async reduce() {
  
    // Wait until the stock price is higher than the limit price
    await this.waitCondition(
      (state) => state.stocks.getPrice(this.stock) >= this.price,
      { timeoutMillis: 0 }, // No timeout.
    );
    
    // Only then post the sell order to the backend
    let amount = await postSellOrder(this.stock);    
    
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
add the `nonReentrant` property to your action class and set it to `true`.

```tsx
class LoadText extends Action { 
  nonReentrant = true; // Here!
   
  reduce() { ... }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#nonreentrant)

### Retry

To retry an action a few times with exponential backoff if it fails,
add the `retry` property to your action class.

```tsx
class LoadText extends Action {   
  retry = {on: true} // Here!
         
  async reduce() { ... }
}
```

Or you can specify the retry policy:

```tsx
class LoadText extends Action {

  retry = {
    initialDelay: 350, // Delay in milliseconds before the first retry
    maxRetries: 3,     // Number of retries before stopping
    multiplier: 2,     // Factor used to increase the delay after each retry
    maxDelay: 5000,    // Maximum delay between retries, in milliseconds
  }
   
  async reduce() { ... }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#retry)

### CheckInternet

To check for an internet connection before running the action, add the `checkInternet`
property. If there is no internet connection, the action stops. You can also show a dialog
with the title "There is no Internet", and the message "Please, verify your connection".

```tsx
class LoadPrices extends Action {    
  checkInternet = { dialog: true } // Here! 
   
  async reduce() { ... } 
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/internet-features#checkinternet)

### UnlimitedRetryCheckInternet

To keep trying an action until it succeeds, add the `unlimitedRetryCheckInternet`
property. If there is no internet, the action waits, and retries until there is.
It also retries if there is internet but the action fails.

```tsx
class LoadPrices extends Action {    
  unlimitedRetryCheckInternet = true
   
  async reduce() { ... } 
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/internet-features#unlimitedretrycheckinternet)

### Debounce

To limit how often an action runs in response to rapid input, add a `debounce` property
to your action class. For example, when a user types into a search bar, debouncing ensures
that not every keystroke triggers a server request. Instead, the action waits until the
user stops typing for a short time before running.

```tsx
class SearchText extends Action {
  constructor(public searchTerm: string) { super(); }
  
  debounce = 300 // Milliseconds
   
  async reduce()  {      
    let result = await loadJson('https://example.com/?q=', this.searchTerm);
    return (state: State) => state.copy({searchResult: result});
  }   
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#debounce)

### IgnoreOld

When the same action may be dispatched again before the previous one finishes (for
example, when the user switches tabs or filters quickly), a slow older request may finish
last, and overwrite the newer information. To prevent that, add the `ignoreOld` property
to your action class.

You can optionally pass the action's `abortSignal` to `fetch` to cancel requests:

```tsx
class LoadTab extends Action {
  constructor(readonly tab: string) { super(); }
  ignoreOld = true;

  async reduce() {
    let response = await fetch(`/api/items?tab=${this.tab}`, {signal: this.abortSignal});
    let items = await response.json();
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
  onMount: (store) => store.dispatch(new LoadUser(userId)),
  onUnmount: (store) => store.abort(LoadUser),
});
```

To abort the actions of several types, pass an array:
`store.abort([LoadUser, LoadPosts])`.

[Learn more](https://kissforreact.org/react/advanced-actions/aborting-actions)

### Throttle

To prevent an action from running too frequently, you can add a `throttle` property to
your action class. The action then runs at most once per throttle period. If you dispatch
it again during that period, the new dispatch is aborted. After the period ends, the next
dispatch runs, and starts a new period.

```tsx
class LoadPrices extends Action {    
  throttle = 5000 // Milliseconds
   
  async reduce()  {      
    let result = await loadJson('https://example.com/prices');
    return (state: State) => state.copy({prices: result});
  } 
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#throttle)

### Fresh

To avoid reloading the same information too often, add a `fresh` property to your action
class. When the action runs, its result is considered fresh for that period of time,
and dispatching it again during that period is aborted. After the period ends,
the data is stale, and the next dispatch runs and starts a new period.

```tsx
class LoadPrices extends Action {    
  fresh = 5000 // Milliseconds
   
  async reduce()  {      
    let result = await loadJson('https://example.com/prices');
    return (state: State) => state.copy({prices: result});
  } 
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#fresh)

### Sequential

To make actions run one at a time, in the exact order they were dispatched, add the
`sequential` property to your action class and set it to `true`. Each dispatched action
waits until all the actions dispatched before it have finished.

```tsx
class SaveItem extends Action {
  sequential = true; // Here!
  constructor(readonly item: Item) { super(); }
   
  async reduce() {
    await saveItem(this.item);
    return null;
  }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/control-features#sequential)

### Polling

To periodically dispatch an action at a fixed interval, add a `poll` property to your
action class (usually as a constructor parameter), and override `createPollingAction()` to
return the action each tick dispatches.

Dispatch it with `Poll.start` to run it right away and start polling, and with `Poll.stop`
to stop polling. Use `Poll.once` (the default) to run it once, without affecting the
polling.

```tsx
class LoadPrices extends Action {
  constructor(readonly poll = Poll.once) { super(); }
  pollInterval = 5000; // Milliseconds
  createPollingAction() { return new LoadPrices(); }
   
  async reduce() {
    let result = await loadJson('https://example.com/prices');
    return (state: State) => state.copy({prices: result});
  }
}

dispatch(new LoadPrices(Poll.start)); // Start polling.
dispatch(new LoadPrices(Poll.stop)); // Stop polling.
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

## Disposing the store

Apps have long-lived things that are not state, and must not go in the state: intervals,
WebSockets, `EventSource`s, `AbortController`s, listeners etc.

Keep them in the store **props**, with `setProp`, and close them with `disposeProp`:

```tsx
class StartClock extends Action {
  reduce() {
    const interval = setInterval(() => this.dispatch(new Tick()), 1000);
    this.setProp('clock', interval, { dispose: clearInterval });
    return null;
  }
}

class StopClock extends Action {
  reduce() {
    this.disposeProp('clock');
    return null;
  }
}
```

To end the store, when the app finishes, the user logs out, or at the end of each test,
call `store.dispose()`. It shuts down the store, stops all the action features, cancels
the waiting `dispatchWhen`s, pauses the persistor, and disposes all the props.
It returns a promise that waits for the async disposals.

[Learn more](https://kissforreact.org/react/miscellaneous/store-props)

&nbsp;

## Environment, dependencies and configuration

Inject the services the actions use (API clients, repositories, analytics...) into the
store, instead of importing them from modules. Each test then creates its own store with
its own dependencies (fakes, for example), with nothing global to set up or reset, and two
stores can live side by side (tests running concurrently, or one store per request in
server-side rendering).

```tsx
const store = createStore<State>({
  initialState: State.initialState,
  environment: Environment.production,
  configuration: (store) => new Config(),
  dependencies: (store) => new Dependencies(store.environment as Environment),
});
```

In tests:

```tsx
const store = createStore<State>({
  initialState: State.initialState,
  environment: Environment.testing,
  dependencies: () => new FakeDependencies(),
});
```

[Learn more](https://kissforreact.org/react/miscellaneous/dependency-injection)

&nbsp;

## Persist the state

You can add a `persistor` to save the state to the local device disk.
It supports serialization of JavaScript objects **and** ES6 class instances.

```tsx
const store = createStore<State>({  
  initialState: new State(),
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
    public items: Item[], 
    public selectedItem: number
  ) {}
}

test('Selecting an item', async () => {

  const store = createStore<State>({      
    initialState: new State([{id: 1, text: 'A'}, {id: 2, text: 'B'}, {id: 3, text: 'C'}], -1)
  });
  
  // Should select item 2
  await store.dispatchAndWait(new SelectItem(2));
  expect(store.state.selectedItem).toBe(2);
  
  // Fail to select item 42
  let status = await store.dispatchAndWait(new SelectItem(42));    
  expect(status.originalError).toBeInstanceOf(UserException);          
});
```

[Learn more](https://kissforreact.org/react/testing/testing-the-app)

&nbsp;

## Advanced setup

If you are the team lead, you can set up the app's infrastructure in one central place,
so developers can focus on business logic.

You can add a `stateObserver` to collect app metrics, an `actionObserver` to log
information to the console during development, and an `errorObserver` to log errors,
and to change them before they are handled.

```tsx
const store = createStore<string>({    
  initialState: '',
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

The team lead can create a base action class that all actions will extend, and add some
common functionality to it. For example, the base class can provide getter shortcuts to
important parts of the state and helper methods to find information.

```tsx
class State {  
  constructor(
    public items: Item[],    
    public selectedItem: number
  ) {}
}

export abstract class Action extends KissAction<State> {

  // Convenience getters   
  get items() { return this.state.items; }
  get selectedItem() { return this.state.selectedItem; }
  
  // Selectors 
  findById(id: number) { return this.items.find((item) => item.id === id); }
  get selectedIndex() { return this.items.findIndex((item) => item.id === this.selectedItem); }
  searchByText(text: string) { return this.items.find((item) => item.text.includes(text)); }
}
```

Now, all actions can use them to access the state in their reducers:

```tsx
class SelectItem extends Action {
  constructor(public id: number) { super(); }

  reduce() {
    let item = this.findById(this.id);
    if (item === undefined) throw new UserException('Item not found');
    return new State(this.items, item.id);
  }
}
```

[Learn more](https://kissforreact.org/react/advanced-actions/base-action-with-common-logic)

&nbsp;

## More

* Complete docs: [https://kissforreact.org](https://kissforreact.org)

* [Kiss GitHub](https://github.com/marcglasberg/kiss-for-react)

* Created by [Marcelo Glasberg](https://glasberg.dev)
  ([GitHub](https://github.com/marcglasberg), [LinkedIn](https://www.linkedin.com/in/marcglasberg/))
