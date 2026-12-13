import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { AbortDispatchException, KissAction, Store, StoreException, UpdateStateAction, UserException } from '../src';
import { ControlledPersistor } from './fixtures/ControlledPersistor';
import { Deferred, flushMicrotasks } from './fixtures/deferred';

reporter(new FeatureFileReporter());

const feature = new Feature('LogOut resets the store');

class Increment extends KissAction<number> {
  reduce() { return this.state + 1; }
}

Bdd(feature)
  .scenario('Reset removes every prop before a fresh action starts, even for JavaScript callers with old options.')
  .given('A store with a plain value and two subscriptions, and an old option asking to keep props.')
  .when('The app resets the store.')
  .then('The new action sees empty props and both subscriptions have stopped.')
  .and('The old logout method is absent and the store can reuse the same keys.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const closed: string[] = [];
    store.setProp('name', 'previous user');
    for (const key of ['user', 'connectivity'])
      store.setProp(key, { unsubscribe() { closed.push(key); } });

    class Initialize extends KissAction<number> {
      reduce() {
        expect(this.props.size).toBe(0);
        expect(closed).toEqual(['user', 'connectivity']);
        this.setProp('name', 'new user');
        return this.state + 1;
      }
    }
    expect(store).not.toHaveProperty('logOut');
    const options = { initialState: 0, resetAction: new Initialize(), disposeProps: false };
    await store.reset(options);
    expect(store.state).toBe(1);
    expect([...store.props]).toEqual([['name', 'new user']]);
  });

Bdd(feature)
  .scenario('A missing reset action is rejected before the store changes.')
  .given('A store with state and props for the current user.')
  .when('The app omits the action to dispatch after reset.')
  .then('The store keeps its state and props and accepts more actions.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    store.setProp('user', 'old');
    // @ts-expect-error JavaScript callers can omit the required action.
    await expect(store.reset({ initialState: 0 })).rejects.toThrow(StoreException);
    expect(store.state).toBe(7);
    expect(store.prop('user')).toBe('old');
    store.dispatch(new Increment());
    expect(store.state).toBe(8);
  });

Bdd(feature)
  .scenario('Reset rejects a missing or null initial state before changing the store.')
  .given('A signed-in user with persisted data and a subscription.')
  .when('A JavaScript caller supplies [state] as the initial state.')
  .then('The store keeps the subscription and the saved state and skips the new action.')
  .example(val('state', 'no value'))
  .example(val('state', 'null'))
  .run(async ctx => {
    const { store, persistor } = persistedStore();
    await store.ready();
    const subscription = new AbortController();
    store.setProp('user', subscription);
    const resetAction = new Increment();
    const options = ctx.example.val('state') === 'null' ? { initialState: null, resetAction } : { resetAction };

    // @ts-expect-error JavaScript callers can pass a missing or null state.
    await expect(store.reset(options)).rejects.toThrow(StoreException);
    expect(subscription.signal.aborted).toBe(false);
    expect(store.prop('user')).toBe(subscription);
    expect(store.state).toBe(7);
    expect(persistor.deleteCount).toBe(0);
    expect(resetAction.status.isDispatched).toBe(false);
  });

function persistedStore() {
  const persistor = new ControlledPersistor<number>({ holdRead: false, stateToRead: 7 });
  const store = new Store<number>({ initialState: 7, persistor, logger: null });
  return { store, persistor };
}

Bdd(feature)
  .scenario('An old action cannot hold a lock, start its reducer, or run after() once the store resets.')
  .given('A non-reentrant action waiting in before, and a pending wait for a state change.')
  .when('The store logs out and runs another instance of the same action.')
  .then('The wait is aborted immediately and only the new action runs reduce and after.')
  .and('The original dispatch completes as aborted when its own work finishes.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const gate = new Deferred();
    const events: string[] = [];
    class Load extends KissAction<number> {
      nonReentrant = true;
      constructor(readonly name: string) { super(); }
      async before() { if (this.name === 'old') await gate.promise; }
      reduce() { events.push('reduce ' + this.name); return 1; }
      after() { events.push('after ' + this.name); }
    }

    const old = new Load('old');
    const pending = store.dispatchAndWait(old);
    const wait = store.waitCondition(s => s === 0, { timeoutMillis: 0 }).catch(error => error);
    const logout = store.reset({ initialState: 0, resetAction: new NoOpResetAction() });
    expect(store.isWaiting(Load)).toBe(false);
    expect(old.abortSignal.aborted).toBe(false);
    await logout;
    expect(await wait).toBeInstanceOf(AbortDispatchException);
    expect(old.status.isCompleted).toBe(false);
    await store.dispatchAndWait(new Load('new'));
    gate.resolve();
    const status = await pending;
    expect(events).toEqual(['reduce new', 'after new']);
    expect(status.isCompleted).toBe(true);
    expect(status.isCompletedOk).toBe(false);
    expect(status.isDispatchAborted).toBe(true);
    expect(status.hasFinishedMethodAfter).toBe(false);
    expect(status.originalError).toBeInstanceOf(AbortDispatchException);
    expect(status.originalError.name).toBe('ActionAbortedByStoreResetOrShutdownException');
    expect(store.isFailed(Load)).toBe(false);
  });

Bdd(feature)
  .scenario('Old action helpers cannot access new props or dispatch children, even from saved callbacks.')
  .given('An action that saves callbacks to read, write and remove props and dispatch an action.')
  .when('The callbacks run after reset.')
  .then('Each call throws, the rejected resource is disposed, and the store remains unchanged.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const resource = new AbortController();
    const child = new Increment();
    class SaveCallbacks extends KissAction<number> {
      reduce() { return null; }
      read = () => this.prop('user');
      list = () => this.props;
      write = () => this.setProp('user', resource);
      remove = () => this.disposeProp('user');
      dispatchChild = () => this.dispatch(child);
    }
    const action = new SaveCallbacks();
    store.dispatch(action);
    await store.reset({ initialState: 0, resetAction: new NoOpResetAction() });
    store.setProp('user', 'new');
    for (const callback of [action.read, action.list, action.write, action.remove, action.dispatchChild])
      expect(callback).toThrow(AbortDispatchException);
    expect(resource.signal.aborted).toBe(true);
    expect(store.prop('user')).toBe('new');
    expect(child.status.isDispatched).toBe(false);
    store.dispatch(child);
    expect(store.state).toBe(1);
  });

Bdd(feature)
  .scenario('A logout action waits for cleanup and the initial save, then dispatches the reset action.')
  .given('A store with a resource, a persistor, and a reset action that waits for external work.')
  .when('An action awaits reset and immediately returns null.')
  .then('The reset action sees a clean store with the initial state already saved.')
  .and('The logout finishes before the reset action finishes, and persistence resumes.')
  .run(async () => {
    const { store, persistor } = persistedStore();
    await store.ready();
    const cleanup = new Deferred();
    const work = new Deferred();
    const events: unknown[] = [];
    store.setProp('user', 'old', { dispose: () => cleanup.promise });
    const oldProps = store.props;
    class Start extends KissAction<number> {
      async reduce() {
        events.push(this.state, this.props.size, persistor.savedState);
        this.setProp('user', 'new');
        await work.promise;
        return (s: number) => s + 1;
      }
    }
    class SignOut extends KissAction<number> {
      async reduce() {
        await this.store.reset({ initialState: 0, resetAction: new Start() });
        return null;
      }
      after() { events.push('old after'); }
    }
    const logout = store.dispatchAndWait(new SignOut());
    await flushMicrotasks();
    expect(store.props.size).toBe(0);
    expect(persistor.deleteCount).toBe(0);
    cleanup.resolve();
    const status = await logout;
    expect(status.isDispatchAborted).toBe(true);
    expect(events).toEqual([0, 0, 0]);
    expect(oldProps.size).toBe(0);
    expect(persistor.savedInitialStates).toEqual([0]);
    expect(store.isWaiting(Start)).toBe(true);
    work.resolve();
    await store.waitAllActions(null, { completeImmediately: true });
    expect(store.state).toBe(1);
    expect(persistor.savedState).toBe(1);
  });

Bdd(feature)
  .scenario('While cleanup is in progress, no application dispatch or second reset can start.')
  .given('The store is disposing a resource.')
  .when('The app tries to dispatch an action and to start another reset.')
  .then('Each attempt fails without consuming the action and the original reset succeeds.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const cleanup = new Deferred();
    store.setProp('user', 'old', { dispose: () => cleanup.promise });
    const action = new Increment();
    const logout = store.reset({ initialState: 0, resetAction: new NoOpResetAction() });
    expect(() => store.dispatch(action)).toThrow(StoreException);
    expect(() => store.dispatchSync(action)).toThrow(StoreException);
    expect(() => store.dispatchAndWait(action)).toThrow(StoreException);
    expect(() => store.dispatchWhen(action, () => false, { timeoutMillis: 0 })).toThrow(StoreException);
    await expect(store.reset({ initialState: 2, resetAction: new NoOpResetAction() })).rejects.toThrow(StoreException);
    cleanup.resolve();
    await logout;
    store.dispatch(action);
    expect(store.state).toBe(1);
  });

Bdd(feature)
  .scenario('A failed logout stops at the failed step and propagates the error through the calling action.')
  .given('A store where [step] fails.')
  .when('An action awaits reset with a reset action.')
  .then('The caller receives the failure and the reset action never starts.')
  .and('Other props are cleaned up and new actions can run with persistence paused.')
  .example(val('step', 'cleanup'))
  .example(val('step', 'delete'))
  .example(val('step', 'save'))
  .run(async ctx => {
    const { store, persistor } = persistedStore();
    await store.ready();
    const step = ctx.example.val('step');
    const failure = new Error(step);
    if (step === 'delete') persistor.deleteError = failure;
    if (step === 'save') persistor.saveInitialStateError = failure;
    store.setProp('first', 1, { dispose: async () => { if (step === 'cleanup') throw failure; } });
    const controller = new AbortController();
    store.setProp('other', controller);
    const options = { initialState: 0, resetAction: new Increment() };
    class SignOut extends KissAction<number> {
      async reduce() { await this.store.reset(options); return null; }
    }
    await expect(store.dispatchAndWait(new SignOut())).rejects.toBe(failure);
    expect(options.resetAction.status.isDispatched).toBe(false);
    expect(controller.signal.aborted).toBe(true);
    expect(persistor.deleteCount).toBe(step === 'cleanup' ? 0 : 1);
    expect(store.state).toBe(step === 'save' ? 0 : 7);
    store.dispatch(new Increment());
    expect(store.state).toBe(step === 'save' ? 1 : 8);
    expect(persistor.persistedStates).toEqual([]);
  });

Bdd(feature)
  .scenario('All store props are removed before cleanup and a failure does not skip other disposals.')
  .given('Two resources, one of which throws immediately and one that takes time to close.')
  .when('The first disposer checks for the second resource and fails.')
  .then('It sees no previous props and reset waits for both disposals before rejecting.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const failure = new Error('cleanup');
    const gate = new Deferred();
    const events: unknown[] = [];
    store.setProp('first', 1, { dispose: () => {
      events.push(store.props.size);
      store.disposeProp('second');
      throw failure;
    } });
    store.setProp('second', 2, { dispose: async () => {
      events.push('started');
      await gate.promise;
      events.push('finished');
    } });
    const logout = store.reset({ initialState: 0, resetAction: new NoOpResetAction() }).catch(error => events.push(error));
    await flushMicrotasks();
    const during = [...events];
    gate.resolve();
    await logout;
    expect(during).toEqual([0, 'started']);
    expect(events).toEqual([0, 'started', 'finished', failure]);
    expect(store.state).toBe(7);
  });

Bdd(feature)
  .scenario('An old dialog cannot advance the error queue after reset.')
  .given('A visible error and a queued error before reset.')
  .when('The store logs out and reports two new errors before the old dialog closes.')
  .then('Only the new dialogs are shown and the old callback does not advance them.')
  .run(async () => {
    const shown: string[] = [];
    const close: (() => void)[] = [];
    const store = new Store<number>({
      initialState: 7, logger: null,
      showUserException: (error, _, next) => { shown.push(error.message); close.push(next); },
    });
    class Fail extends KissAction<number> {
      constructor(readonly message: string) { super(); }
      reduce(): never { throw new UserException(this.message); }
    }
    store.dispatch(new Fail('old'));
    store.dispatch(new Fail('discard'));
    await store.reset({ initialState: 0, resetAction: new NoOpResetAction() });
    expect(store.isFailed(Fail)).toBe(false);
    store.dispatch(new Fail('first'));
    store.dispatch(new Fail('second'));
    close[0]();
    expect(shown).toEqual(['old', 'first']);
    close[1]();
    expect(shown).toEqual(['old', 'first', 'second']);
  });

Bdd(feature)
  .scenario('A reset action must be unused, and the internal state change must bypass application mocks.')
  .given('A used action, a prop and a mock that ignores UpdateStateAction.')
  .when('The app tries to log out with the used action, then with a new action.')
  .then('The first attempt changes nothing and the new action runs on the initial state.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const used = new Increment();
    store.dispatch(used);
    store.setProp('user', 'old');
    store.mocks.add(UpdateStateAction<number>, null);
    await expect(store.reset({ initialState: 0, resetAction: used })).rejects.toThrow(StoreException);
    expect(store.state).toBe(8);
    expect(store.prop('user')).toBe('old');
    await store.reset({ initialState: 0, resetAction: new Increment() });
    expect(store.state).toBe(1);
    expect(store.props.size).toBe(0);
  });

Bdd(feature)
  .scenario('A synchronous initialization failure reaches the logout caller once, with persistence resumed.')
  .given('A reset action that throws in reduce.')
  .when('The logout action awaits reset.')
  .then('The dispatch rejects with that error and only the new action is recorded as failed.')
  .and('Later state changes are saved.')
  .run(async () => {
    const { store, persistor } = persistedStore();
    await store.ready();
    const failure = new Error('Failed to initialize');
    class Start extends KissAction<number> {
      reduce(): never { throw failure; }
    }
    class SignOut extends KissAction<number> {
      async reduce() {
        await this.store.reset({ initialState: 0, resetAction: new Start() });
        return null;
      }
    }
    await expect(store.dispatchAndWait(new SignOut())).rejects.toBe(failure);
    expect(store.isFailed(Start)).toBe(true);
    expect(store.isFailed(SignOut)).toBe(false);
    store.dispatch(new Increment());
    expect(persistor.savedState).toBe(1);
  });

Bdd(feature)
  .scenario('Logging out discards queued actions and releases the queue for the next user.')
  .given('Two sequential actions, with the first still waiting for a response.')
  .when('The store logs out and dispatches a new action with the same queue key.')
  .then('The new action runs before the old request finishes and neither old action runs after.')
  .and('The original dispatchAndWaitAll still waits for the request.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const gate = new Deferred();
    const events: string[] = [];
    class Work extends KissAction<number> {
      sequential = true;
      constructor(readonly name: string) { super(); }
      async reduce() {
        events.push(this.name);
        if (this.name === 'running') await gate.promise;
        return (n: number) => n + 1;
      }
      after() { events.push('after ' + this.name); }
    }
    const running = new Work('running');
    const queued = new Work('queued');
    const group = store.dispatchAndWaitAll([running, queued]);
    await flushMicrotasks();
    expect(events).toEqual(['running']);
    const wait = store.waitAllActions(null).catch(error => error);
    await store.reset({ initialState: 0, resetAction: new NoOpResetAction() });
    expect(await wait).toBeInstanceOf(AbortDispatchException);
    await store.dispatchAndWait(new Work('new'));
    expect(running.status.isCompleted).toBe(false);
    expect(queued.status.isDispatchAborted).toBe(true);
    gate.resolve();
    await group;
    expect(running.status.isDispatchAborted).toBe(true);
    expect(events).toEqual(['running', 'new', 'after new']);
    expect(store.state).toBe(1);
  });

Bdd(feature)
  .scenario('A dispatch cannot start after reset if its mock calls reset.')
  .given('A mock that starts reset before returning its replacement action.')
  .when('The app dispatches the mocked action.')
  .then('The replacement never starts and the store has the requested state.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const replacement = new Increment();
    let logout: Promise<void> | undefined;
    store.mocks.add(Increment, () => {
      logout = store.reset({ initialState: 0, resetAction: new NoOpResetAction() });
      return replacement;
    });
    const status = await store.dispatchAndWait(new Increment());
    await logout;
    expect(status.isDispatchAborted).toBe(true);
    expect(replacement.status.isDispatched).toBe(false);
    expect(store.state).toBe(0);
  });
