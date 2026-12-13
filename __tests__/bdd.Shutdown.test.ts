import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { AbortDispatchException, KissAction, Store, StoreException } from '../src';
import { Deferred, flushMicrotasks } from './fixtures/deferred';
import { ControlledPersistor } from './fixtures/ControlledPersistor';

reporter(new FeatureFileReporter());
const feature = new Feature('Permanent store shutdown');

class Increment extends KissAction<number> {
  reduce() { return this.state + 1; }
}

class ThrottledPersistor extends ControlledPersistor<number> {
  constructor() { super({ holdRead: false, stateToRead: 1 }); }
  get throttle() { return 60_000; }
}

Bdd(feature)
  .scenario('Shutdown saves the latest change without waiting for the throttle.')
  .given('Two changes waiting to be saved.')
  .when('The app shuts down twice.')
  .then('The latest state is saved once before resources close.')
  .run(async () => {
    const persistor = new ThrottledPersistor();
    const store = new Store<number>({ initialState: 1, persistor, logger: null });
    await store.ready();
    const atClose: (number | null)[] = [];
    store.setProp('resource', 1, { dispose: () => { atClose.push(persistor.savedState); } });
    store.dispatch(new Increment());
    store.dispatch(new Increment());
    expect(persistor.persistedStates).toEqual([]);
    const first = store.shutdown();
    expect(store.shutdown()).toBe(first);
    await first;
    expect(persistor.persistedStates).toEqual([3]);
    expect(atClose).toEqual([3]);
  });

Bdd(feature)
  .scenario('Shutdown waits for a running write with [policy].')
  .given('A write in progress and a newer change.')
  .when('The app shuts down and tries to dispatch another action.')
  .then('No action runs and resources stay open until all requested writes finish.')
  .example(val('policy', 'default'), val('latest', 3))
  .example(val('policy', 'paused persistence'), val('latest', 2))
  .example(val('policy', 'persist false'), val('latest', 2))
  .run(async ctx => {
    const policy = ctx.example.val('policy');
    const gate = new Deferred();
    class HeldWrite extends ControlledPersistor<number> {
      async persistDifference(last: number | null, state: number) {
        if (state === 2) await gate.promise;
        await super.persistDifference(last, state);
      }
    }
    const persistor = new HeldWrite({ holdRead: false, stateToRead: 1 });
    const store = new Store<number>({ initialState: 1, persistor, logger: null });
    await store.ready();
    const atClose: (number | null)[] = [];
    store.setProp('resource', 1, { dispose: () => { atClose.push(persistor.savedState); } });
    store.dispatch(new Increment());
    store.dispatch(new Increment());
    if (policy === 'paused persistence') store.pausePersistor();
    const shutdown = policy === 'persist false' ? store.shutdown({ persist: false }) : store.shutdown();
    expect(store.shutdown({ persist: policy !== 'default' })).toBe(shutdown);
    store.dispatch(new Increment());
    await flushMicrotasks();
    expect(atClose).toEqual([]);
    expect(persistor.persistedStates).toEqual([]);
    gate.resolve();
    await shutdown;
    expect(store.state).toBe(3);
    expect(persistor.persistedStates).toEqual(policy === 'default' ? [2, 3] : [2]);
    expect(atClose).toEqual([ctx.example.val('latest')]);
  });

Bdd(feature)
  .scenario('Shutdown waits for the initial save without writing twice.')
  .given('A new store still saving its initial state.')
  .when('The app shuts down before the save finishes.')
  .then('The store closes resources after the initial save and makes no other write.')
  .run(async () => {
    const persistor = new ControlledPersistor<number>({ holdRead: false });
    persistor.holdSaveInitialState = true;
    const store = new Store<number>({ initialState: 1, persistor, logger: null });
    const controller = new AbortController();
    store.setProp('controller', controller);
    await flushMicrotasks();
    const shutdown = store.shutdown();
    await flushMicrotasks();
    expect(controller.signal.aborted).toBe(false);
    persistor.finishSavingInitialState();
    await shutdown;
    expect(controller.signal.aborted).toBe(true);
    expect(persistor.savedInitialStates).toEqual([1]);
    expect(persistor.persistedStates).toEqual([]);
  });

Bdd(feature)
  .scenario('Shutdown from a state listener saves the change the listener just saw.')
  .given('A listener that closes the store as soon as the state changes.')
  .when('An action increments the state.')
  .then('The store saves the incremented value.')
  .run(async () => {
    const persistor = new ThrottledPersistor();
    const store = new Store<number>({ initialState: 1, persistor, logger: null });
    await store.ready();
    store._subscribeState(() => { void store.shutdown(); });
    store.dispatch(new Increment());
    expect(store.isShutdown).toBe(true);
    await store.shutdown();
    expect(persistor.persistedStates).toEqual([2]);
  });

Bdd(feature)
  .scenario('Shutdown preserves an explicit deletion.')
  .given('The app deleted its saved state and made no further changes.')
  .when('The store shuts down.')
  .then('The deleted data is not written back.')
  .run(async () => {
    const persistor = new ThrottledPersistor();
    const store = new Store<number>({ initialState: 0, persistor, logger: null });
    await store.ready();
    await store.deleteStateFromPersistence();
    await store.shutdown();
    expect(persistor.deleteCount).toBe(1);
    expect(persistor.persistedStates).toEqual([]);
  });

Bdd(feature)
  .scenario('Shutdown after a failed reset keeps persistence paused.')
  .given('The previous user has unsaved changes and deletion failed during reset.')
  .when('The store shuts down.')
  .then('The previous user’s changes are not written back.')
  .run(async () => {
    const persistor = new ThrottledPersistor();
    const store = new Store<number>({ initialState: 1, persistor, logger: null });
    await store.ready();
    store.dispatch(new Increment());
    persistor.deleteError = new Error('Deletion failed');
    await expect(store.reset({ initialState: 0, resetAction: new Increment() }))
      .rejects.toBe(persistor.deleteError);
    await store.shutdown();
    expect(persistor.persistedStates).toEqual([]);
  });

Bdd(feature)
  .scenario('A failed final save does not prevent shutdown.')
  .given('A pending change and a persistor that rejects the save.')
  .when('The store shuts down.')
  .then('The store reports the failure once and releases its resources.')
  .run(async () => {
    const persistor = new ThrottledPersistor();
    persistor.persistError = new Error('Save failed');
    const errors: unknown[] = [];
    const store = new Store<number>({
      initialState: 1, persistor, logger: null,
      errorObserver: ({ error }) => { errors.push(error); return null; },
    });
    await store.ready();
    const controller = new AbortController();
    store.setProp('controller', controller);
    store.dispatch(new Increment());
    await expect(store.shutdown()).resolves.toBeUndefined();
    expect(errors).toEqual([persistor.persistError]);
    expect(controller.signal.aborted).toBe(true);
  });

Bdd(feature)
  .scenario('A response that arrives after shutdown cannot change state or run after.')
  .given('An action waiting for a response.')
  .when('The store shuts down, then the response arrives.')
  .then('The action finishes as aborted and the store keeps its last state.')
  .run(async () => {
    const gate = new Deferred();
    const events: string[] = [];
    class Load extends KissAction<number> {
      async reduce() {
        await gate.promise;
        return () => 42;
      }
      after() { events.push('after'); }
      followUp() { this.dispatch(new Increment()); }
    }

    const store = new Store<number>({ initialState: 7, logger: null });
    const action = new Load();
    const result = store.dispatchAndWait(action);
    await store.shutdown();
    gate.resolve();
    const status = await result;
    expect(store.state).toBe(7);
    expect(events).toEqual([]);
    expect(status.isDispatchAborted).toBe(true);
    expect(status.hasFinishedMethodAfter).toBe(false);
    expect(status.originalError).toBeInstanceOf(AbortDispatchException);
    expect(status.originalError.name).toBe('ActionAbortedByStoreResetOrShutdownException');
    expect(() => action.followUp()).toThrow(AbortDispatchException);
    expect(store.isWaiting(Load)).toBe(false);
    expect(store.isFailed(Load)).toBe(false);
  });

Bdd(feature)
  .scenario('All callers wait for the same cleanup, including a call from a disposer.')
  .given('A resource that calls shutdown again while it closes.')
  .when('The app requests shutdown twice.')
  .then('Every call returns the same promise and cleanup runs once.')
  .run(async () => {
    const store = new Store<number>({ initialState: 1, logger: null });
    const gate = new Deferred();
    let nested: Promise<void> | undefined;
    let calls = 0;
    store.setProp('socket', 1, { dispose: () => {
      calls++;
      nested = store.shutdown();
      return gate.promise;
    } });
    const first = store.shutdown();
    const second = store.shutdown();
    let finished = false;
    void second.then(() => { finished = true; });
    await flushMicrotasks();
    const early = finished;
    gate.resolve();
    await first;
    expect(early).toBe(false);
    expect(second).toBe(first);
    expect(nested).toBe(first);
    expect(store.shutdown()).toBe(first);
    expect(calls).toBe(1);
  });

Bdd(feature)
  .scenario('Shutdown stops new work immediately, even while a resource is closing.')
  .given('A pending wait and a resource that takes time to close.')
  .when('Shutdown starts and the app tries to dispatch, wait or reset.')
  .then('The store aborts dispatches and waits and rejects reset without calling application code.')
  .run(async () => {
    const store = new Store<number>({ initialState: 7, logger: null });
    const gate = new Deferred();
    store.setProp('socket', 1, { dispose: () => gate.promise });
    const wait = store.waitCondition(() => false, { timeoutMillis: 0 }).catch(error => error);
    const events: string[] = [];
    store.mocks.add(Increment, () => { events.push('mock'); return null; });
    const pending = store.shutdown();
    expect(store.isShutdown).toBe(true);
    expect(await wait).toBeInstanceOf(AbortDispatchException);
    await expect(store.waitCondition(() => true, { timeoutMillis: 0 })).rejects.toThrow(AbortDispatchException);
    await expect(store.waitAllActions(null, { completeImmediately: true })).rejects.toThrow(AbortDispatchException);
    store.dispatchWhen(new Increment(), () => { events.push('condition'); return true; }, { timeoutMillis: 0 });
    store.dispatch(new Increment());
    store.dispatchSync(new Increment());
    expect((await store.dispatchAndWait(new Increment())).isDispatchAborted).toBe(true);
    await expect(store.reset({ initialState: 0, resetAction: new Increment() })).rejects.toThrow(StoreException);
    gate.resolve();
    await pending;
    expect(events).toEqual([]);
    expect(store.state).toBe(7);
    expect(store).not.toHaveProperty('setShutDown');
    expect(store).not.toHaveProperty('dispose');
    expect(store).not.toHaveProperty('isDisposed');
  });

Bdd(feature)
  .scenario('Shutdown during startup prevents a late read from changing memory or storage.')
  .given('A persistor still reading [result].')
  .when('The app shuts down before the read finishes.')
  .then('The store keeps its last state and never deletes or writes data.')
  .example(val('result', 'a saved state'))
  .example(val('result', 'no saved state'))
  .example(val('result', 'a read error'))
  .run(async ctx => {
    const result = ctx.example.val('result');
    const persistor = new ControlledPersistor<number>({ stateToRead: result === 'a saved state' ? 42 : null });
    if (result === 'a read error') persistor.readError = new Error('Read failed');
    const store = new Store<number>({ initialState: 1, persistor, logger: null });
    await store.shutdown();
    expect((await store.dispatchAndWait(new Increment())).isDispatchAborted).toBe(true);
    persistor.finishReading();
    await store.ready();
    store.resumePersistor();
    await store.persistAndPausePersistor();
    expect(store.state).toBe(1);
    expect(persistor.deleteCount).toBe(0);
    expect(persistor.savedInitialStates).toEqual([]);
    expect(persistor.persistedStates).toEqual([]);
  });

Bdd(feature)
  .scenario('Shutdown prevents a reset from deleting a write that is already in progress.')
  .given('A persistor saving a change and a reset waiting to delete the saved state.')
  .when('The store shuts down and the write finishes.')
  .then('The reset fails, the write is kept and the initialization action never starts.')
  .run(async () => {
    const gate = new Deferred();
    class HeldWrite extends ControlledPersistor<number> {
      async persistDifference(last: number | null, state: number) {
        await gate.promise;
        await super.persistDifference(last, state);
      }
    }
    const persistor = new HeldWrite({ holdRead: false, stateToRead: 1 });
    const store = new Store<number>({ initialState: 1, persistor, logger: null });
    await store.ready();
    store.dispatch(new Increment());
    const resetAction = new Increment();
    const pending = store.reset({ initialState: 0, resetAction });
    await flushMicrotasks();
    const shutdown = store.shutdown();
    gate.resolve();
    await expect(pending).rejects.toThrow(StoreException);
    await shutdown;
    expect(persistor.savedState).toBe(2);
    expect(persistor.deleteCount).toBe(0);
    expect(resetAction.status.isDispatched).toBe(false);
  });

Bdd(feature)
  .scenario('A failing status listener cannot prevent shutdown from closing resources.')
  .given('A status listener that throws and a store with a resource to close.')
  .when('The store shuts down.')
  .then('The store reports the error and releases the resource.')
  .run(async () => {
    const errors: unknown[] = [];
    const store = new Store<number>({
      initialState: 1, logger: null,
      errorObserver: ({ error }) => { errors.push(error); return null; },
    });
    const controller = new AbortController();
    store.setProp('controller', controller);
    const failure = new Error('Status listener failed');
    store._subscribeStatus(() => { throw failure; });
    await store.shutdown();
    expect(errors).toEqual([failure]);
    expect(controller.signal.aborted).toBe(true);
  });

Bdd(feature)
  .scenario('Shutdown while checking an action key resolves dispatchAndWait.')
  .given('An action that shuts down the store while computing its non-reentrant key.')
  .when('The app dispatches the action and waits for its status.')
  .then('The dispatch is aborted immediately and the reducer never runs.')
  .run(async () => {
    const store = new Store<number>({ initialState: 1, logger: null });
    class Stop extends Increment {
      nonReentrant = true;
      computeNonReentrantKey() {
        void store.shutdown();
        return 'key';
      }
    }
    const pending = store.dispatchAndWait(new Stop());
    await store.shutdown();
    const status = await Promise.race([pending, Promise.resolve(null)]);
    expect(status?.isDispatchAborted).toBe(true);
    expect(store.state).toBe(1);
  });
