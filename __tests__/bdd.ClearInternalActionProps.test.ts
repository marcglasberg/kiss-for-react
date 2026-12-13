import { expect, jest } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { KissAction, OptimisticCommand, Poll, Store, UserException } from '../src';
import { Deferred } from './fixtures/deferred';
import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { delayMillis } from '../src/utils';

reporter(new FeatureFileReporter());

const feature = new Feature('Clear internal action props');
const logger = (_obj: any) => {};

class State {
  constructor(readonly count: number) {
  }

  toString() {
    return `State(${this.count})`;
  }
}

// Sync action that adds `value` to the count, and keeps its data fresh for 5 seconds.
class LoadFresh extends KissAction<State> {
  fresh = 5000;

  constructor(readonly value: number, readonly trace: string[]) { super(); }

  reduce() {
    this.trace.push(`load ${this.value}`);
    return new State(this.state.count + this.value);
  }
}

Bdd(feature)
  .scenario('After a reset, fresh actions run again.')
  .given('An action with fresh, that was dispatched, and whose data is still fresh.')
  .when('The store resets.')
  .and('The action with fresh is dispatched again.')
  .then('It runs again, even though its fresh period has not ended.')
  .run(async (_) => {
    const log: string[] = [];
    const store = new Store<State>({ initialState: new State(0), logger: logger });

    store.dispatch(new LoadFresh(1, log));
    store.dispatch(new LoadFresh(10, log)); // Aborted, since it's still fresh.
    expect(log).toEqual(['load 1']);

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    expect(store.state.count).toBe(0);

    store.dispatch(new LoadFresh(100, log));
    expect(log).toEqual(['load 1', 'load 100']);
    expect(store.state.count).toBe(100);
  });

Bdd(feature)
  .scenario('After a reset, throttled actions run again.')
  .given('An action with throttle, that was dispatched, and whose throttle period has not ended.')
  .when('The store resets.')
  .and('The action with throttle is dispatched again.')
  .then('It runs again.')
  .run(async (_) => {
    class LoadThrottled extends KissAction<State> {
      throttle = 5000;

      constructor(readonly trace: string[]) { super(); }

      reduce() {
        this.trace.push('load');
        return null;
      }
    }

    const log: string[] = [];
    const store = new Store<State>({ initialState: new State(0), logger: logger });

    store.dispatch(new LoadThrottled(log));
    store.dispatch(new LoadThrottled(log)); // Aborted, since it's throttled.
    expect(log).toEqual(['load']);

    await store.reset({ initialState: store.state, resetAction: new NoOpResetAction() });

    store.dispatch(new LoadThrottled(log));
    expect(log).toEqual(['load', 'load']);
  });

Bdd(feature)
  .scenario('Shutting down the store stops the debounced actions that are waiting.')
  .given('An action with debounce, that was dispatched, and is waiting for its debounce period.')
  .when('The store shuts down.')
  .then('The action finishes right away, without running its reducer.')
  .and('It does not fail.')
  .run(async (_) => {
    class SearchText extends KissAction<State> {
      debounce = 5000;

      constructor(readonly trace: string[]) { super(); }

      reduce() {
        this.trace.push('search');
        return new State(this.state.count + 1);
      }
    }

    const log: string[] = [];
    const store = new Store<State>({ initialState: new State(0), logger: logger });

    const promise = store.dispatchAndWait(new SearchText(log));
    await delayMillis(10);
    expect(store.isWaiting(SearchText)).toBe(true);

    await store.shutdown();

    const status = await promise;
    expect(status.isDispatchAborted).toBe(true);
    expect(store.isWaiting(SearchText)).toBe(false);
    expect(log).toEqual([]);
    expect(store.state.count).toBe(0);
  });

Bdd(feature)
  .scenario('Shutting down the store stops all polling.')
  .given('An action that is polling.')
  .when('The store shuts down.')
  .then('No more polling ticks are dispatched.')
  .run(async (_) => {
    class Count extends KissAction<State> {
      pollInterval = 30;

      constructor(readonly poll = Poll.once) { super(); }

      createPollingAction() { return new Count(); }

      reduce() {
        return new State(this.state.count + 1);
      }
    }

    const store = new Store<State>({ initialState: new State(0), logger: logger });

    store.dispatch(new Count(Poll.start));
    await delayMillis(100);
    expect(store.state.count).toBeGreaterThan(1);

    await store.shutdown();
    const count = store.state.count;

    await delayMillis(100);
    expect(store.state.count).toBe(count);
  });

Bdd(feature)
  .scenario('Shutting down the store discards the actions waiting in sequential queues.')
  .given('A sequential action that is running, and two sequential actions waiting behind it.')
  .when('The store shuts down.')
  .then('The waiting actions are discarded, without running.')
  .and('The running action cannot apply its result, and new actions are ignored.')
  .run(async (_) => {
    const started = new Deferred();
    const finish = new Deferred();
    class Add extends KissAction<State> {
      sequential = true;

      constructor(readonly value: number, readonly trace: string[]) { super(); }

      async reduce() {
        this.trace.push(`start ${this.value}`);
        started.resolve();
        await finish.promise;
        this.trace.push(`end ${this.value}`);
        return (state: State) => new State(state.count + this.value);
      }
    }

    const log: string[] = [];
    const store = new Store<State>({ initialState: new State(0), logger: logger });

    const running = new Add(1, log);
    const waiting1 = new Add(10, log);
    const waiting2 = new Add(100, log);
    const first = store.dispatchAndWait(running);
    await started.promise;
    const promise1 = store.dispatchAndWait(waiting1);
    const promise2 = store.dispatchAndWait(waiting2);

    await store.shutdown();

    const status1 = await promise1;
    const status2 = await promise2;
    expect(status1.isDispatchAborted).toBe(true);
    expect(status2.isDispatchAborted).toBe(true);
    expect(waiting1.wasDiscardedFromSequentialQueue).toBe(true);
    expect(waiting2.wasDiscardedFromSequentialQueue).toBe(true);

    const late = await store.dispatchAndWait(new Add(1000, log));
    expect(late.isDispatched).toBe(false);
    finish.resolve();
    expect((await first).isDispatchAborted).toBe(true);
    expect(log).toEqual(['start 1', 'end 1']);
    expect(store.state.count).toBe(0);
  });

Bdd(feature)
  .scenario('Shutdown invalidates a running nonReentrant action.')
  .given('A nonReentrant action that is running.')
  .when('The store shuts down.')
  .and('The same action is dispatched again, while the first is still running.')
  .then('The second dispatch is still aborted.')
  .run(async (_) => {
    class Save extends KissAction<State> {
      nonReentrant = true;

      constructor(readonly trace: string[]) { super(); }

      async reduce() {
        this.trace.push('save');
        await delayMillis(50);
        return null;
      }
    }

    const log: string[] = [];
    const store = new Store<State>({ initialState: new State(0), logger: logger });

    const first = store.dispatchAndWait(new Save(log));
    await store.shutdown();
    store.dispatch(new Save(log));

    expect((await first).isDispatchAborted).toBe(true);
    expect(log).toEqual(['save']);
  });

Bdd(feature)
  .scenario('Shutting down the store aborts an action that is waiting to retry.')
  .given('An action that keeps retrying, with {Feature}.')
  .and('It is waiting to retry, because {Reason}.')
  .when('The store shuts down.')
  .then('The action stops retrying right away, without waiting for the retry delay.')
  .and('It is aborted: it does not count as failed, and its dispatchAndWait resolves.')
  .and('It is no longer in progress.')
  .example(val('Feature', 'retry = { maxRetries: -1 }'), val('Reason', 'it failed'))
  .example(val('Feature', 'retry = { maxRetries: 3 }'), val('Reason', 'it failed'))
  .example(val('Feature', 'unlimitedRetryCheckInternet = true'), val('Reason', 'it failed'))
  .example(val('Feature', 'unlimitedRetryCheckInternet = true'), val('Reason', 'there is no internet'))
  .run(async (ctx) => {
    jest.useFakeTimers();
    try {
      const store = new Store<RetryState>({ initialState: new RetryState(0), logger: logger });
      store.isFailed(LoadValue); // So that the store keeps track of this failed action.
      const action = createRetryAction(ctx.example.val('Feature'), ctx.example.val('Reason'));
      const promise = store.dispatchAndWait(action);

      await jest.advanceTimersByTimeAsync(100);
      expect(store.isWaiting(LoadValue)).toBe(true);
      const runs = action.runs;

      await store.shutdown();
      const status = await promise;

      expect(status.isDispatchAborted).toBe(true);
      expect(store.isFailed(LoadValue)).toBe(false);
      expect(store.isWaiting(LoadValue)).toBe(false);

      // It doesn't run again.
      await jest.advanceTimersByTimeAsync(60000);
      expect(action.runs).toBe(runs);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('An attempt that is running when the store shuts down is not retried if it fails.')
  .given('An action with "retry = { maxRetries: -1 }", that fails after 1000 millis.')
  .and('It is running an attempt.')
  .when('The store shuts down, and then the attempt fails.')
  .then('The action is aborted, without retrying.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<RetryState>({ initialState: new RetryState(0), logger: logger });
      const action = new LoadValue({ failures: Infinity, reduceMillis: 1000 });
      action.retry = { maxRetries: -1 };
      const promise = store.dispatchAndWait(action);

      await jest.advanceTimersByTimeAsync(500);
      expect(action.runs).toBe(1);

      await store.shutdown();
      await jest.advanceTimersByTimeAsync(500);
      const status = await promise;

      expect(status.isDispatchAborted).toBe(true);
      expect(action.runs).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('The last attempt, if running when the store shuts down, is aborted if it fails.')
  .given('An action with "retry = { initialDelay: 100, maxRetries: {Max retries} }", whose attempts fail after 1000 millis.')
  .and('It is running its last attempt.')
  .when('The store shuts down, and then the attempt fails.')
  .then('The action is aborted: it does not count as failed, and its dispatchAndWait resolves.')
  .example(val('Max retries', 0))
  .example(val('Max retries', 1))
  .run(async (ctx) => {
    jest.useFakeTimers();
    try {
      const maxRetries: number = ctx.example.val('Max retries');
      const store = new Store<RetryState>({ initialState: new RetryState(0), logger: logger });
      store.isFailed(LoadValue); // So that the store keeps track of this failed action.
      const action = new LoadValue({ failures: Infinity, reduceMillis: 1000 });
      action.retry = { initialDelay: 100, maxRetries };
      const promise = store.dispatchAndWait(action);
      promise.catch(() => {}); // Before the fix, it rejected with the error.

      // Each attempt takes 1000 millis, plus the 100 millis wait before each retry.
      await jest.advanceTimersByTimeAsync(maxRetries * 1100 + 500);
      expect(action.runs).toBe(maxRetries + 1);

      await store.shutdown();
      await jest.advanceTimersByTimeAsync(500);
      expect(action.status.isCompleted).toBe(true);
      expect(action.status.isDispatchAborted).toBe(true);
      expect(store.isFailed(LoadValue)).toBe(false);
      expect(action.runs).toBe(maxRetries + 1);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('An attempt that is running when the store shuts down cannot change the state even if it succeeds.')
  .given('An action with "retry = { maxRetries: -1 }", that takes 1000 millis to succeed.')
  .and('It is running an attempt.')
  .when('The store shuts down, and then the attempt succeeds.')
  .then('The store ignores the result and the action finishes as aborted.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<RetryState>({ initialState: new RetryState(0), logger: logger });
      const action = new LoadValue({ failures: 0, reduceMillis: 1000 });
      action.retry = { maxRetries: -1 };
      const promise = store.dispatchAndWait(action);

      await jest.advanceTimersByTimeAsync(500);
      await store.shutdown();
      await jest.advanceTimersByTimeAsync(500);
      const status = await promise;

      expect(status.isDispatchAborted).toBe(true);
      expect(store.state.value).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('After a reset, an action that was blocked by a retrying action runs, and retries as usual.')
  .given('An action with "unlimitedRetryCheckInternet = true", waiting to retry because there is no internet.')
  .and('While it retries, another dispatch of the same action is aborted, since it is non-reentrant.')
  .when('The store resets.')
  .and('The same action is dispatched again.')
  .then('The new action runs, and retries as usual until there is internet.')
  .and('The old action does not run anymore.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<RetryState>({ initialState: new RetryState(0), logger: logger });
      const env = { internet: false };
      const oldAction = new LoadValue({ failures: 0, env });
      oldAction.unlimitedRetryCheckInternet = true;
      const oldPromise = store.dispatchAndWait(oldAction);
      await jest.advanceTimersByTimeAsync(3000);

      const blocked = new LoadValue({ failures: 0, env });
      blocked.unlimitedRetryCheckInternet = true;
      expect((await store.dispatchAndWait(blocked)).isDispatched).toBe(false);

      await store.reset({ initialState: store.state, resetAction: new NoOpResetAction() });
      expect((await oldPromise).isDispatchAborted).toBe(true);

      const newAction = new LoadValue({ failures: 0, env });
      newAction.unlimitedRetryCheckInternet = true;
      const newPromise = store.dispatchAndWait(newAction);
      await jest.advanceTimersByTimeAsync(3000);
      expect(newAction.attempts).toBeGreaterThan(1);

      env.internet = true;
      await jest.advanceTimersByTimeAsync(1000);
      expect((await newPromise).isCompletedOk).toBe(true);
      expect(oldAction.runs).toBe(0);
      expect(store.state.value).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('Shutting down the store aborts an optimistic command that is waiting to retry.')
  .given('An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".')
  .and('Its server call failed, and it is waiting to retry.')
  .when('The store shuts down.')
  .then('The command stops retrying right away, without waiting for the retry delay.')
  .and('It is aborted: it does not count as failed, and its dispatchAndWait resolves.')
  .and('It does not roll back the optimistic value, and does not reload.')
  .and('The server call does not run again.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<number>({ initialState: 0, logger: logger });
      store.isFailed(SaveNumber); // So that the store keeps track of this failed action.
      const action = new SaveNumber({ sendMillis: 10, fails: true });
      const promise = store.dispatchAndWait(action);

      await jest.advanceTimersByTimeAsync(100);
      expect(action.calls).toBe(1);
      expect(store.isWaiting(SaveNumber)).toBe(true);

      await store.shutdown();
      await jest.advanceTimersByTimeAsync(0);
      expect(action.status.isCompleted).toBe(true);
      const status = await promise;

      expect(status.isDispatchAborted).toBe(true);
      expect(store.isFailed(SaveNumber)).toBe(false);
      expect(store.isWaiting(SaveNumber)).toBe(false);
      expect(store.state).toBe(1);
      expect(action.reloads).toBe(0);

      // It doesn't run again.
      await jest.advanceTimersByTimeAsync(60000);
      expect(action.calls).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('An optimistic command whose server call is running when the store shuts down is not retried if it fails.')
  .given('An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".')
  .and('Its server call is running, and will fail after 1000 millis.')
  .when('The store shuts down, and then the server call fails.')
  .then('The command is aborted, without retrying.')
  .and('It does not roll back the optimistic value, and does not reload.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<number>({ initialState: 0, logger: logger });
      store.isFailed(SaveNumber); // So that the store keeps track of this failed action.
      const action = new SaveNumber({ sendMillis: 1000, fails: true });
      const promise = store.dispatchAndWait(action);

      await jest.advanceTimersByTimeAsync(500);
      expect(action.calls).toBe(1);

      await store.shutdown();
      await jest.advanceTimersByTimeAsync(500);
      expect(action.status.isCompleted).toBe(true);
      const status = await promise;

      expect(status.isDispatchAborted).toBe(true);
      expect(store.isFailed(SaveNumber)).toBe(false);
      expect(store.state).toBe(1);
      expect(action.reloads).toBe(0);

      await jest.advanceTimersByTimeAsync(60000);
      expect(action.calls).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('An optimistic command whose server call is running when the store shuts down ignores a successful server response.')
  .given('An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".')
  .and('Its server call is running, and will succeed after 1000 millis, with a response.')
  .when('The store shuts down, and then the server call succeeds.')
  .then('The optimistic value stays in memory and the command finishes as aborted.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<number>({ initialState: 0, logger: logger });
      const action = new SaveNumber({ sendMillis: 1000, fails: false });
      const promise = store.dispatchAndWait(action);

      await jest.advanceTimersByTimeAsync(500);
      await store.shutdown();
      await jest.advanceTimersByTimeAsync(500);
      const status = await promise;

      expect(status.isDispatchAborted).toBe(true);
      expect(store.state).toBe(1);
      expect(action.calls).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('An optimistic command whose last server call is running when the store shuts down is aborted if it fails.')
  .given('An optimistic command with "retry = { initialDelay: 1000, maxRetries: {Max retries} }".')
  .and('Its last server call is running, and will fail after 1000 millis.')
  .when('The store shuts down, and then the server call fails.')
  .then('The command is aborted: it does not count as failed.')
  .and('It does not roll back the optimistic value, and does not reload.')
  .example(val('Max retries', 0))
  .example(val('Max retries', 1))
  .run(async (ctx) => {
    jest.useFakeTimers();
    try {
      const maxRetries: number = ctx.example.val('Max retries');
      const store = new Store<number>({ initialState: 0, logger: logger });
      store.isFailed(SaveNumber); // So that the store keeps track of this failed action.
      const action = new SaveNumber({ sendMillis: 1000, fails: true });
      action.retry = { initialDelay: 1000, maxRetries };
      const promise = store.dispatchAndWait(action);
      promise.catch(() => {});

      // Each server call takes 1000 millis, plus the 1000 millis wait before the retry.
      await jest.advanceTimersByTimeAsync(maxRetries * 2000 + 500);
      expect(action.calls).toBe(maxRetries + 1);

      await store.shutdown();
      await jest.advanceTimersByTimeAsync(500);
      expect(action.status.isCompleted).toBe(true);
      expect(action.status.isDispatchAborted).toBe(true);
      expect(store.isFailed(SaveNumber)).toBe(false);
      expect(store.state).toBe(1);
      expect(action.reloads).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('Shutting down the store aborts an optimistic command that is waiting to retry.')
  .given('An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".')
  .and('Its server call failed, and it is waiting to retry.')
  .when('The store is shut down.')
  .then('The command is aborted right away, without retrying.')
  .and('It does not roll back the optimistic value.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<number>({ initialState: 0, logger: logger });
      const action = new SaveNumber({ sendMillis: 10, fails: true });
      const promise = store.dispatchAndWait(action);

      await jest.advanceTimersByTimeAsync(100);
      expect(action.calls).toBe(1);

      await store.shutdown();
      await jest.advanceTimersByTimeAsync(0);
      expect(action.status.isCompleted).toBe(true);
      expect((await promise).isDispatchAborted).toBe(true);
      expect(store.state).toBe(1);

      await jest.advanceTimersByTimeAsync(60000);
      expect(action.calls).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('An optimistic command dispatched after a reset retries as usual.')
  .given('An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }", waiting to retry.')
  .and('The store reset, which aborted it.')
  .when('The same command is dispatched again, and its server call always fails.')
  .then('The new command is not aborted, since the old one released its key.')
  .and('It retries 3 times, and then fails, rolling back the optimistic value.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<number>({ initialState: 0, logger: logger });
      store.isFailed(SaveNumber); // So that the store keeps track of this failed action.
      const oldAction = new SaveNumber({ sendMillis: 10, fails: true });
      const oldPromise = store.dispatchAndWait(oldAction);
      await jest.advanceTimersByTimeAsync(100);

      await store.reset({ initialState: store.state, resetAction: new NoOpResetAction() });
      expect((await oldPromise).isDispatchAborted).toBe(true);

      const newAction = new SaveNumber({ sendMillis: 10, fails: true });
      const newPromise = store.dispatchAndWait(newAction);
      await jest.advanceTimersByTimeAsync(60000);
      const status = await newPromise;

      expect(status.isDispatchAborted).toBe(false);
      expect(status.isCompletedFailed).toBe(true);
      expect(newAction.calls).toBe(4);
      expect(store.isFailed(SaveNumber)).toBe(true);
      expect(store.state).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

Bdd(feature)
  .scenario('An action dispatched after a reset still fails normally on its last attempt.')
  .given('The store reset.')
  .and('Then, an action with "retry = { initialDelay: 100, maxRetries: 1 }", whose attempts always fail, is dispatched.')
  .when('Its last attempt fails.')
  .then('The action fails, and is not aborted.')
  .run(async (_) => {
    jest.useFakeTimers();
    try {
      const store = new Store<RetryState>({ initialState: new RetryState(0), logger: logger });
      store.isFailed(LoadValue); // So that the store keeps track of this failed action.
      await store.reset({ initialState: store.state, resetAction: new NoOpResetAction() });

      const action = new LoadValue({ failures: Infinity, reduceMillis: 1000 });
      action.retry = { initialDelay: 100, maxRetries: 1 };
      const promise = store.dispatchAndWait(action);
      await jest.advanceTimersByTimeAsync(5000);
      const status = await promise;

      expect(action.runs).toBe(2);
      expect(status.isDispatchAborted).toBe(false);
      expect(status.isCompletedFailed).toBe(true);
      expect(store.isFailed(LoadValue)).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

// Optimistic command that applies the value 1, and retries its server call. The server call
// either always fails, or succeeds with the response 2.
class SaveNumber extends OptimisticCommand<number, number> {
  retry = { initialDelay: 1000, maxRetries: 3 };
  calls = 0;
  reloads = 0;

  constructor(readonly opts: { sendMillis: number, fails: boolean }) { super(); }

  optimisticValue() {
    return 1;
  }

  getValueFromState(state: number) {
    return state;
  }

  applyValueToState(_state: number, value: number) {
    return value;
  }

  async sendCommandToServer(_value: number) {
    this.calls++;
    await delayMillis(this.opts.sendMillis);
    if (this.opts.fails) throw new UserException('Command failed.');
    return 2;
  }

  applyServerResponseToState(_state: number, serverResponse: number) {
    return serverResponse;
  }

  async reloadFromServer() {
    this.reloads++;
    return 0;
  }
}

function createRetryAction(feature: string, reason: string): LoadValue {
  const noInternet = reason === 'there is no internet';
  const action = new LoadValue({
    failures: noInternet ? 0 : Infinity,
    env: { internet: !noInternet },
  });
  if (feature === 'retry = { maxRetries: -1 }') action.retry = { maxRetries: -1 };
  else if (feature === 'retry = { maxRetries: 3 }') action.retry = { maxRetries: 3 };
  else action.unlimitedRetryCheckInternet = true;
  return action;
}

class RetryState {
  constructor(readonly value: number) {}
}

// Async action that fails its first `failures` runs, each after `reduceMillis`, and then adds 1
// to the value. Its internet connection is `env.internet`.
class LoadValue extends KissAction<RetryState> {
  /** How many times the reducer ran. */
  runs = 0;

  readonly failures: number;
  readonly reduceMillis: number;
  readonly connection: { internet: boolean };

  constructor({ failures, reduceMillis = 0, env = { internet: true } }: {
    failures: number,
    reduceMillis?: number,
    env?: { internet: boolean },
  }) {
    super();
    this.failures = failures;
    this.reduceMillis = reduceMillis;
    this.connection = env;
  }

  protected hasInternet(): Promise<boolean> {
    return Promise.resolve(this.connection.internet);
  }

  async reduce(): Promise<(state: RetryState) => RetryState> {
    this.runs++;
    if (this.reduceMillis > 0) await new Promise(resolve => setTimeout(resolve, this.reduceMillis));
    if (this.runs <= this.failures) throw new UserException('Failed');
    return (state: RetryState) => new RetryState(state.value + 1);
  }
}
