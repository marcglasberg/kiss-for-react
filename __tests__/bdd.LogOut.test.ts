import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { KissAction, Persistor, Store, StoreException } from '../src';
import { delayMillis } from '../src/utils';

import { Deferred } from './fixtures/deferred';

reporter(new FeatureFileReporter());

const feature = new Feature('LogOut');
const logger = (_: any) => {
};

Bdd(feature)
  .scenario('After reset, the store state is the given initial-state.')
  .given('A store with a persistor, and a state that was changed by actions.')
  .when('We call reset with a new initial-state.')
  .then('When reset returns, the store state is the initial-state.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);

    store.dispatch(new Increment());
    store.dispatch(new Increment());
    expect(store.state.count).toBe(2);

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    expect(store.state.count).toBe(0);
  });

Bdd(feature)
  .scenario('reset deletes the persisted state, and then persists the initial-state.')
  .given('A store with a persistor, and a persisted state.')
  .when('We call reset.')
  .then('The persisted state is deleted.')
  .and('The initial-state is persisted afterwards.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.savedState?.count).toBe(1);
    persistor.record = [];

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });

    expect(persistor.record).toEqual([
      'delete',
      'persist 0',
    ]);
    expect(persistor.savedState?.count).toBe(0);
  });

Bdd(feature)
  .scenario('reset waits until all the logout work is done before returning.')
  .given('A store with a slow persistor.')
  .when('We await reset.')
  .then('It returns only after the deletion and the persistence of the initial-state.')
  .run(async (_) => {
    const persistor = new RecordingPersistor(50);
    const store = await createStore(persistor);

    store.dispatch(new Increment());
    await delayMillis(100);
    expect(persistor.savedState?.count).toBe(1);

    const start = Date.now();
    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    const elapsed = Date.now() - start;

    // Delete 50 + persist 50.
    expect(elapsed).toBeGreaterThanOrEqual(90);
    expect(store.state.count).toBe(0);
    expect(persistor.savedState?.count).toBe(0);
  });

Bdd(feature)
  .scenario('After reset, the persistor keeps persisting new state changes.')
  .given('A store with a persistor.')
  .when('We call reset.')
  .and('Then dispatch an action that changes the state.')
  .then('The new state is persisted.')
  .and('The persistor is not paused.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);

    store.dispatch(new Increment());
    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    expect(persistor.savedState?.count).toBe(0);

    store.dispatch(new Increment());
    store.dispatch(new Increment());
    await delayMillis(10);
    expect(store.state.count).toBe(2);
    expect(persistor.savedState?.count).toBe(2);
    expect((store as any)._processPersistence.isPaused).toBe(false);
  });

Bdd(feature)
  .scenario('During reset the store does not accept new actions. After reset it does.')
  .given('A store with a persistor.')
  .when('We dispatch an action while reset is running.')
  .then('Dispatch throws a StoreException without running the action.')
  .and('Actions dispatched after reset returns are accepted.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);

    const resetPromise = store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });

    expect(() => store.dispatch(new Increment())).toThrow(StoreException);
    expect(store.state.count).toBe(0);

    await resetPromise;
    expect(store.state.count).toBe(0);

    store.dispatch(new Increment());
    expect(store.state.count).toBe(1);
  });

Bdd(feature)
  .scenario('A late result cannot overwrite the state saved by reset.')
  .given('A store with a persistor and an action waiting for a response.')
  .when('The store resets and then the response arrives.')
  .then('Both the store and the persistor keep the new state.')
  .run(async () => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);
    const response = new Deferred();
    class SlowIncrement extends KissAction<State> {
      async reduce() {
        await response.promise;
        return (state: State) => new State(state.count + 1);
      }
    }

    const running = store.dispatchAndWait(new SlowIncrement());
    await store.reset({ initialState: new State(8), resetAction: new NoOpResetAction() });
    expect(store.isWaiting(SlowIncrement)).toBe(false);
    expect(persistor.savedState?.count).toBe(8);
    response.resolve();
    expect((await running).isDispatchAborted).toBe(true);
    expect(store.state.count).toBe(8);
    expect(persistor.record).toEqual(['delete', 'persist 8']);
  });

Bdd(feature)
  .scenario('reset cancels a pending throttled persistence.')
  .given('A store with a persistor that has a throttle.')
  .and('A state change that is waiting for the throttle to persist.')
  .when('We call reset.')
  .then('The pending state is never persisted.')
  .run(async (_) => {
    const persistor = new RecordingPersistor(0, 200);
    const store = await createStore(persistor);
    persistor.record = [];

    // First change persists right away (throttle window starts), second waits for the timer.
    store.dispatch(new Increment());
    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.record).toEqual(['persist 1']);

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    await delayMillis(300);

    expect(persistor.record).toEqual([
      'persist 1',
      'delete',
      'persist 0',
    ]);
    expect(persistor.savedState?.count).toBe(0);
  });

Bdd(feature)
  .scenario('reset called while the state is being persisted waits for that persistence to finish.')
  .given('A store with a slow persistor.')
  .and('A state change that is currently being persisted.')
  .when('We call reset and await it.')
  .then('The state is only deleted after the ongoing persistence finishes.')
  .and('reset only returns after the whole logout is done.')
  .run(async (_) => {
    const persistor = new RecordingPersistor(100);
    const store = await createStore(persistor);
    persistor.record = [];

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.record).toEqual(['persist 1']); // Still persisting.

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });

    expect(persistor.record).toEqual([
      'persist 1',
      'persisted 1',
      'delete',
      'persist 0',
      'persisted 0',
    ]);
    expect(store.state.count).toBe(0);
    expect(persistor.savedState?.count).toBe(0);

    // And persistence still works afterwards.
    store.dispatch(new Increment());
    await delayMillis(150);
    expect(persistor.savedState?.count).toBe(1);
  });

Bdd(feature)
  .scenario('reset keeps persistence paused when deleting the state fails.')
  .given('A store with a persistor whose deleteState throws.')
  .when('We call reset.')
  .then('reset rejects with the error.')
  .and('The store accepts actions again and keeps persistence paused.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);
    persistor.failDelete = true;

    await expect(
      store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() })
    ).rejects.toThrow('delete failed');

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(store.state.count).toBe(1);
    expect(persistor.savedState?.count).toBe(0);
  });

async function createStore(persistor: RecordingPersistor): Promise<Store<State>> {
  const store = new Store<State>({ initialState: new State(0), logger, persistor });
  // Let the persistor read the (null) state, and save the initial state.
  while (!persistor.initialized) await delayMillis(5);
  // Let the throttle window that starts with the store creation pass.
  await delayMillis(persistor.throttleMillis ?? 0);
  persistor.record = [];
  return store;
}

class State {
  constructor(readonly count: number) {
  }
}

class Increment extends KissAction<State> {
  reduce() {
    return new State(this.state.count + 1);
  }
}

class RecordingPersistor extends Persistor<State> {
  savedState: State | null = null;
  record: string[] = [];
  failDelete = false;
  initialized = false;

  constructor(readonly delay = 0, readonly throttleMillis: number | null = null) {
    super();
  }

  async readState(): Promise<State | null> {
    await delayMillis(this.delay);
    return this.savedState;
  }

  async saveInitialState(state: State) {
    await super.saveInitialState(state);
    this.initialized = true;
  }

  async deleteState() {
    if (this.failDelete) throw new Error('delete failed');
    this.record.push('delete');
    await delayMillis(this.delay);
    this.savedState = null;
  }

  async persistDifference(_: State | null, newState: State) {
    this.record.push('persist ' + newState.count);
    if (this.delay > 0) {
      await delayMillis(this.delay);
      this.record.push('persisted ' + newState.count);
    }
    this.savedState = newState;
  }

  get throttle(): number | null {
    return this.throttleMillis;
  }
}
