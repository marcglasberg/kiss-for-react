import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect, jest } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { AsyncReducer, configureActions, KissAction, Poll, Store, UserException } from '../src';

reporter(new FeatureFileReporter());
const feature = new Feature('Function action execution features');
type State = { count: number };
const createAction = configureActions<State>();
const newStore = () => new Store<State>({ initialState: { count: 0 }, logger: () => {} });
class Gate {
  open!: () => void;
  readonly promise = new Promise<void>(resolve => this.open = resolve);
}

Bdd(feature)
  .scenario('Function actions use the existing retry pipeline and preserve local variables between attempts.')
  .given('An action that checks the internet, fails once, and decides whether to retry through this.')
  .when('The same factory is dispatched twice.')
  .then('Each instance starts its own local counter, retries once, and keeps lifecycle order.')
  .run(async () => {
    jest.useFakeTimers();
    try {
      const trace: string[] = [];
      const Load = () => {
        let local = 0;
        return createAction({ type: Load, retry: { on: true, initialDelay: 1 }, checkInternet: { abort: true },
          limit: 2,
          async hasInternet() { trace.push('internet'); return true; },
          before() { trace.push('before'); },
          async reduce(): AsyncReducer<State> {
            local++; trace.push(`attempt ${local}`);
            if (local < this.limit) throw new Error('retry');
            return state => ({ count: state.count + local });
          },
          shouldRetry(error, attempt): boolean { return error instanceof Error && attempt < this.limit; },
          after() { trace.push('after'); },
        });
      };
      const store = newStore();
      for (let i = 0; i < 2; i++) {
        const action = Load(), pending = store.dispatchAndWait(action);
        await jest.advanceTimersByTimeAsync(10); await pending;
        expect(action.attempts).toBe(1);
        expect(action.status.isCompletedOk).toBe(true);
      }
      expect(store.state.count).toBe(4);
      expect(trace).toEqual(['internet', 'before', 'attempt 1', 'attempt 2', 'after', 'internet', 'before', 'attempt 1', 'attempt 2', 'after']);
    } finally { jest.useRealTimers(); }
  });

Bdd(feature)
  .scenario('Function actions keep the existing keyed concurrency and freshness behavior for {Feature}.')
  .given('Two overlapping actions with the same key and an independent store.')
  .when('Both actions are dispatched and their work finishes.')
  .then('Only the results allowed by the selected feature change state, and another store has independent locks.')
  .example(val('Feature', 'nonReentrant'), val('Expected', 1))
  .example(val('Feature', 'ignoreOld'), val('Expected', 2))
  .example(val('Feature', 'throttle'), val('Expected', 1))
  .example(val('Feature', 'fresh'), val('Expected', 1))
  .example(val('Feature', 'sequential'), val('Expected', 3))
  .run(async ctx => {
    const selected = ctx.example.val('Feature');
    const Save = (amount: number, gate: Gate) => createAction({ type: Save,
      nonReentrant: selected === 'nonReentrant', ignoreOld: selected === 'ignoreOld',
      throttle: selected === 'throttle' ? 10000 : undefined, fresh: selected === 'fresh' ? 10000 : undefined,
      sequential: selected === 'sequential',
      nonReentrantKeyParams() { return 'shared'; }, ignoreOldKeyParams() { return 'shared'; },
      throttleLockBuilder() { return 'shared'; }, freshKeyParams() { return 'shared'; }, sequentialKeyParams() { return 'shared'; },
      async reduce(): AsyncReducer<State> { await gate.promise; return state => ({ count: state.count + amount }); },
    });
    const store = newStore(), other = newStore(), firstGate = new Gate(), secondGate = new Gate();
    const first = store.dispatchAndWait(Save(1, firstGate));
    const secondAction = Save(2, secondGate), second = store.dispatchAndWait(secondAction);
    if (selected === 'sequential') expect(secondAction.isWaitingInSequentialQueue).toBe(true);
    firstGate.open(); await first; secondGate.open(); await second;
    expect(store.state.count).toBe(ctx.example.val('Expected'));
    const open = new Gate(); open.open(); await other.dispatchAndWait(Save(10, open));
    expect(other.state.count).toBe(10);
    await store.shutdown(); await other.shutdown();
  });

Bdd(feature)
  .scenario('Debouncing function actions runs only the final request with its own captured arguments.')
  .given('Two actions of the same factory dispatched inside the debounce interval.')
  .when('The debounce timer expires.')
  .then('Only the second request runs and uses its own value.')
  .run(async () => {
    jest.useFakeTimers();
    try {
      const Save = (amount: number) => createAction({ type: Save, debounce: 20,
        debounceLockBuilder() { return 'shared'; },
        reduce(): State { return { count: this.state.count + amount }; },
      });
      const store = newStore();
      const first = store.dispatchAndWait(Save(1)), second = store.dispatchAndWait(Save(3));
      await jest.advanceTimersByTimeAsync(30); await Promise.all([first, second]);
      expect(store.state.count).toBe(3);
      await store.shutdown();
    } finally { jest.useRealTimers(); }
  });

Bdd(feature)
  .scenario('Polling function actions creates fresh instances, respects focus and connectivity, and stops on disposal.')
  .given('A function action with an annotated polling factory and a fixed interval.')
  .when('Polling is started, paused by focus and connectivity, restarted, stopped, and disposed.')
  .then('Every run uses a fresh action and the store controls all polling timers.')
  .run(async () => {
    jest.useFakeTimers();
    const store = newStore();
    try {
      const instances: object[] = [];
      const Count = (poll = Poll.once) => createAction({ type: Count, poll, pollInterval: 100,
        createPollingAction(): KissAction<State> { return Count(); },
        reduce(): State { instances.push(this); return { count: this.state.count + 1 }; },
      });
      store.isWaiting(Count); store.abort(Count);
      store.dispatch(Count(Poll.start)); await jest.advanceTimersByTimeAsync(100);
      expect(store.state.count).toBe(2);
      store.setFocused(false); await jest.advanceTimersByTimeAsync(200);
      expect(store.state.count).toBe(2);
      store.setFocused(true); store.setOnline(false); await jest.advanceTimersByTimeAsync(100);
      const paused = store.state.count;
      await jest.advanceTimersByTimeAsync(100); expect(store.state.count).toBe(paused);
      store.setOnline(true); store.dispatch(Count(Poll.runNowAndRestart));
      await jest.advanceTimersByTimeAsync(100);
      expect(store.state.count).toBeGreaterThan(paused);
      store.dispatch(Count(Poll.stop)); const stopped = store.state.count;
      await jest.advanceTimersByTimeAsync(300); expect(store.state.count).toBe(stopped);
      store.dispatch(Count(Poll.once)); expect(store.state.count).toBe(stopped + 1);
      store.dispatch(Count(Poll.start)); await store.shutdown(); const disposed = store.state.count;
      await jest.advanceTimersByTimeAsync(300); expect(store.state.count).toBe(disposed);
      expect(new Set(instances).size).toBe(instances.length);
      expect(new Set(instances.map(action => action.constructor)).size).toBe(1);
    } finally { await store.shutdown(); jest.useRealTimers(); }
  });

Bdd(feature)
  .scenario('Logout prevents an old function action from dispatching stale child work.')
  .given('A parent action waiting for a request and a stored resource with cleanup.')
  .when('The store logs out before the parent request finishes and then disposes its resources.')
  .then('Neither the old result nor child work changes the state after reset, and resources are released.')
  .run(async () => {
    const gate = new Gate(), store = newStore();
    let disposed = 0;
    const Child = () => createAction({ type: Child, reduce(): State { return { count: 100 }; } });
    const Parent = () => createAction({ type: Parent,
      async reduce(): AsyncReducer<State> {
        await gate.promise; this.dispatch(Child()); return () => ({ count: 99 });
      },
    });
    store.setProp('resource', {}, { dispose: () => { disposed++; } });
    const pending = store.dispatchAndWait(Parent());
    await store.reset({ initialState: { count: 0 }, resetAction: new NoOpResetAction() });
    gate.open(); await pending; await store.shutdown();
    expect(store.state.count).toBe(0);
    expect(disposed).toBe(1);
  });

Bdd(feature)
  .scenario('Cancellation interrupts unlimited retries and internet checks preserve their normal failure behavior.')
  .given('An action with unlimited retry and an action whose internet check fails.')
  .when('The retrying action is cancelled and the offline action is dispatched.')
  .then('Retry stops without a state update and the existing internet exception is recorded.')
  .run(async () => {
    jest.useFakeTimers();
    const store = newStore();
    try {
      const Retry = () => createAction({ type: Retry, unlimitedRetryCheckInternet: true,
        async hasInternet() { return true; },
        async reduce(): Promise<null> { throw new Error('retry'); },
      });
      const action = Retry(), pending = store.dispatchAndWait(action);
      await jest.advanceTimersByTimeAsync(0); store.abort(Retry); await pending;
      expect(action.isAborted).toBe(true);
      const Offline = () => createAction({ type: Offline, checkInternet: { dialog: true },
        async hasInternet() { return false; },
        noInternetException() { return new UserException('offline'); },
        async reduce(): Promise<null> { throw new Error('must not run'); },
      });
      await store.dispatchAndWait(Offline());
      expect(store.exceptionFor(Offline)?.message).toBe('offline');
      expect(store.state.count).toBe(0);
    } finally { await store.shutdown(); jest.useRealTimers(); }
  });
