import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { KissAction, Persistor, Store, StoreException } from '../src';
import { delayMillis } from '../src/utils';

reporter(new FeatureFileReporter());

const logout = new Feature('persistAndPausePersistor during logout');
const feature = new Feature('persistAndPausePersistor during reset');

type State = { n: number };

/**
 * A persistor that keeps the saved state in memory, and records its calls. Each save takes
 * `delay` milliseconds (read when the save starts). Its throttle is 1 second, so that a state
 * change is not saved right away.
 */
class SlowPersistor extends Persistor<State> {
  stored: State | null = null;
  calls: string[] = [];
  delay = 0;

  async readState() {
    return null;
  }

  async deleteState() {
    this.calls.push('delete');
    this.stored = null;
  }

  async persistDifference(_last: State | null, newState: State) {
    const delay = this.delay;
    this.calls.push(`save start ${newState.n}`);
    await delayMillis(delay);
    this.stored = newState;
    this.calls.push(`save end ${newState.n}`);
  }

  get throttle() {
    return 1000;
  }
}

class SetN extends KissAction<State> {
  constructor(readonly n: number) {
    super();
  }

  reduce() {
    return {n: this.n};
  }
}

// Creates a store with the given persistor. The old user's state `{n: 7}` is not saved yet,
// since it's waiting for the throttle of the persistor.
async function createStoreWithUnsavedState(persistor: SlowPersistor): Promise<Store<State>> {
  const store = new Store<State>({initialState: {n: 0}, logger: null, persistor});
  await store.ready();
  store.dispatch(new SetN(7));
  await delayMillis(1);
  persistor.calls = [];
  return store;
}

Bdd(logout)
  .scenario('Pausing persistence during a logout action does not save the previous user’s state.')
  .given('A store with a persistor, and a state of the previous user that is not saved yet.')
  .and('Saving the initial state takes [Save time] ms.')
  .when('A logout action starts reset and the app calls persistAndPausePersistor during cleanup.')
  .then('The state of the previous user is never saved.')
  .and('The saved state, and the last persisted state, are the initial-state of reset.')
  .and('When persistAndPausePersistor finishes, the initial-state of reset is already saved.')
  .example(val('Save time', 60))
  .example(val('Save time', 0))
  .run(async (ctx) => {
    const persistor = new SlowPersistor();
    const store = await createStoreWithUnsavedState(persistor);
    let storedWhenPersistAndPauseFinished: State | null = null;

    class Logout extends KissAction<State> {
      async reduce() {
        await this.store.reset({ initialState: {n: 0}, resetAction: new NoOpResetAction() });
        return null;
      }
    }

    persistor.delay = ctx.example.val('Save time');
    const action = store.dispatchAndWait(new Logout());
    const persistAndPause = store.persistAndPausePersistor()
      .then(() => storedWhenPersistAndPauseFinished = persistor.stored);
    const [status] = await Promise.all([action, persistAndPause]);
    expect(status.isDispatchAborted).toBe(true);

    expect(persistor.calls).not.toContain('save start 7');
    expect(persistor.stored).toEqual({n: 0});
    expect(store.getLastPersistedStateFromPersistor()).toEqual({n: 0});
    expect(store.state).toEqual({n: 0});
    expect(storedWhenPersistAndPauseFinished).toEqual({n: 0});
  });

Bdd(feature)
  .scenario('After persistAndPausePersistor is called during reset, the persistor stays paused after reset.')
  .given('A store with a persistor.')
  .and('persistAndPausePersistor was called while reset was running.')
  .when('reset finishes, and then the state changes.')
  .then('The new state is not saved, since the persistor is paused.')
  .and('When persistAndPausePersistor is called again, the new state is saved.')
  .run(async (_) => {
    const persistor = new SlowPersistor();
    const store = await createStoreWithUnsavedState(persistor);

    const reset = store.reset({ initialState: {n: 0}, resetAction: new NoOpResetAction() });
    const persistAndPause = store.persistAndPausePersistor();
    await Promise.all([reset, persistAndPause]);

    store.dispatch(new SetN(3));
    await delayMillis(20);
    expect(persistor.stored).toEqual({n: 0});

    await store.persistAndPausePersistor();
    expect(persistor.stored).toEqual({n: 3});
  });

Bdd(feature)
  .scenario('A second reset cannot interrupt an initial save but can run after it finishes.')
  .given('A store with a persistor writing the first initial state.')
  .when('A second reset runs before the save completes.')
  .then('The second reset rejects without deleting the first state.')
  .and('A later reset replaces and saves the state normally.')
  .run(async (_) => {
    const persistor = new SlowPersistor();
    const store = await createStoreWithUnsavedState(persistor);

    persistor.delay = 60;
    const reset1 = store.reset({ initialState: {n: 1}, resetAction: new NoOpResetAction() });
    await delayMillis(5);
    expect(persistor.calls).toEqual(['delete', 'save start 1']);
    await expect(store.reset({ initialState: {n: 2}, resetAction: new NoOpResetAction() })).rejects.toThrow(StoreException);
    await reset1;
    expect(persistor.stored).toEqual({n: 1});
    persistor.delay = 0;
    await store.reset({ initialState: {n: 2}, resetAction: new NoOpResetAction() });

    expect(persistor.calls).toEqual(['delete', 'save start 1', 'save end 1', 'delete', 'save start 2', 'save end 2']);
    expect(persistor.stored).toEqual({n: 2});
    expect(store.state).toEqual({n: 2});
    expect(store.getLastPersistedStateFromPersistor()).toEqual({n: 2});
  });
