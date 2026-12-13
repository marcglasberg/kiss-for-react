import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { KissAction, Persistor, Store, StoreException } from '../src';
import { delayMillis } from '../src/utils';

reporter(new FeatureFileReporter());

const feature = new Feature('LogOut keeps the persistor paused and the store shut down');
const logger = (_: any) => {
};

Bdd(feature)
  .scenario('A successful reset resumes a persistor paused before reset.')
  .given('A store with a persistor, and a state that was changed by actions.')
  .and('The persistor is paused.')
  .when('We call reset.')
  .then('The persisted state is deleted, and the initial-state is persisted.')
  .and('After reset, the persistor saves state changes again.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);
    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.savedState?.count).toBe(1);
    persistor.record = [];

    store.pausePersistor();
    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    expect(persistor.record).toEqual(['delete', 'persist 0']);

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(store.state.count).toBe(1);
    expect(persistor.record).toEqual(['delete', 'persist 0', 'persist 1']);
    expect(persistor.savedState?.count).toBe(1);
  });

Bdd(feature)
  .scenario('A caller can pause persistence again after a successful reset.')
  .given('A store that has just logged out.')
  .and('We pause persistence and change the state.')
  .when('The persistor is resumed.')
  .then('The new state is persisted.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    store.pausePersistor();
    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.savedState?.count).toBe(0);

    store.resumePersistor();
    await delayMillis(10);
    expect(persistor.savedState?.count).toBe(1);
  });

Bdd(feature)
  .scenario('A store that is shut down rejects reset without changing the persisted state.')
  .given('A store with a persistor, and a state that was changed by actions.')
  .and('The store is shut down.')
  .when('We call reset.')
  .then('The call rejects and the store and persisted state are unchanged.')
  .and('After reset, the store still does not accept new actions.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);
    store.dispatch(new Increment());
    await delayMillis(10);

    await store.shutdown();
    await expect(store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() })).rejects.toThrow(StoreException);
    expect(store.state.count).toBe(1);
    expect(persistor.savedState?.count).toBe(1);

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(store.state.count).toBe(1);

    expect(store.isShutdown).toBe(true);
  });

Bdd(feature)
  .scenario('Without a persistor, a store that is shut down also rejects reset.')
  .given('A store without a persistor, and a state that was changed by actions.')
  .and('The store is shut down.')
  .when('We call reset.')
  .then('The call rejects and the state remains unchanged.')
  .and('After reset, the store still does not accept new actions.')
  .run(async (_) => {
    const store = new Store<State>({ initialState: new State(0), logger });
    store.dispatch(new Increment());

    await store.shutdown();
    await expect(store.reset({ initialState: new State(100), resetAction: new NoOpResetAction() })).rejects.toThrow(StoreException);
    expect(store.state.count).toBe(1);

    store.dispatch(new Increment());
    expect(store.state.count).toBe(1);
  });

Bdd(feature)
  .scenario('A persistor paused while reset is running stays paused after reset.')
  .given('A store with a persistor.')
  .and('reset is running.')
  .when('The persistor is paused.')
  .then('After reset, state changes are not persisted, since the persistor is still paused.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);

    const resetPromise = store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    store.pausePersistor();
    await resetPromise;
    expect(persistor.savedState?.count).toBe(0);

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(store.state.count).toBe(1);
    expect(persistor.savedState?.count).toBe(0);
  });

Bdd(feature)
  .scenario('A persistor resumed while reset is running does not persist the old state.')
  .given('A store with a persistor, and a persisted state.')
  .and('reset is running, and is deleting the persisted state.')
  .when('The persistor is resumed.')
  .then('The old state is not persisted again. Only the initial-state is persisted.')
  .and('After reset, the persistor persists the new state changes.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);
    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.savedState?.count).toBe(1);
    persistor.record = [];

    persistor.deleteDelay = 50;
    const resetPromise = store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    while (!persistor.record.includes('delete')) await delayMillis(1);
    store.resumePersistor();
    await resetPromise;
    await delayMillis(10);

    expect(persistor.record).toEqual(['delete', 'persist 0']);
    expect(persistor.savedState?.count).toBe(0);

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.savedState?.count).toBe(1);
  });

Bdd(feature)
  .scenario('Shutting down the store during reset stops the reset.')
  .given('A store with a persistor.')
  .and('reset is running.')
  .when('The store is shut down.')
  .then('The reset rejects before applying the initial state.')
  .and('After reset, the store still does not accept new actions.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);
    store.dispatch(new Increment());

    const resetPromise = store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    await store.shutdown();
    await expect(resetPromise).rejects.toThrow(StoreException);
    expect(store.state.count).toBe(1);

    store.dispatch(new Increment());
    expect(store.state.count).toBe(1);
  });

Bdd(feature)
  .scenario('A second reset cannot replace the initial state of a reset in progress.')
  .given('A store with a persistor, that is not shut down, and whose persistor is not paused.')
  .when('We call reset twice, without waiting for the first one to finish.')
  .then('The second call rejects and the first call applies its initial state.')
  .and('The store accepts new actions, and they are persisted.')
  .run(async (_) => {
    const persistor = new RecordingPersistor();
    const store = await createStore(persistor);
    store.dispatch(new Increment());

    const reset1 = store.reset({ initialState: new State(10), resetAction: new NoOpResetAction() });
    const reset2 = store.reset({ initialState: new State(20), resetAction: new NoOpResetAction() });
    await expect(reset2).rejects.toThrow(StoreException);
    await reset1;
    expect(store.state.count).toBe(10);

    store.dispatch(new Increment());
    await delayMillis(10);
    expect(store.state.count).toBe(11);
    expect(persistor.savedState?.count).toBe(11);
  });

async function createStore(persistor: RecordingPersistor): Promise<Store<State>> {
  const store = new Store<State>({ initialState: new State(0), logger, persistor });
  await store.ready();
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
  deleteDelay = 0;

  async readState(): Promise<State | null> {
    return this.savedState;
  }

  async deleteState() {
    this.record.push('delete');
    if (this.deleteDelay > 0) await delayMillis(this.deleteDelay);
    this.savedState = null;
  }

  async persistDifference(_: State | null, newState: State) {
    this.record.push('persist ' + newState.count);
    this.savedState = newState;
  }

  get throttle(): number | null {
    return 0;
  }
}
