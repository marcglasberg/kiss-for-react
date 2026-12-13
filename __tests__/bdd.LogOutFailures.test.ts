import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect, jest } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { KissAction, Persistor, Store } from '../src';
import { delayMillis } from '../src/utils';

reporter(new FeatureFileReporter());

const feature = new Feature('LogOut failures');

/** What the `errorObserver` does with the errors. */
type Observer = 'no errorObserver' | 'returns null' | 'returns the error' | 'returns another error';

Bdd(feature)
  .scenario('If deleting the persisted state fails, reset rejects before replacing the state.')
  .given('A store with a persistor, and a saved state.')
  .and('The persistor fails to delete the saved state.')
  .and('The store has <Observer>.')
  .when('We call reset with a new initial-state.')
  .then('The store and the persistor keep their previous state.')
  .and('The persistor does not attempt an initial save.')
  .and('The errorObserver got the delete error, with a null action, before reset rejected.')
  .and('reset rejects with the delete error.')
  .and('There is no unhandled promise rejection.')
  .example(val('Observer', 'no errorObserver'))
  .example(val('Observer', 'returns null'))
  .example(val('Observer', 'returns the error'))
  .example(val('Observer', 'returns another error'))
  .run(async (ctx) => {
    const observer: Observer = ctx.example.val('Observer');

    // Given:
    const persistor = new FailingPersistor();
    const { store, observed } = await createStore(persistor, observer);
    store.dispatch(new Increment());
    store.dispatch(new Increment());
    await delayMillis(10);
    expect(persistor.savedState?.count).toBe(2);
    persistor.failDelete = true;
    persistor.record = [];

    // When:
    const { rejection, unhandled, observedWhenRejected } = await resetAndCatch(store, observed);

    // Then:
    expect(store.state.count).toBe(2);
    expect(persistor.savedState?.count).toBe(2);
    expect(persistor.record).toEqual(['delete (failed)']);
    if (observer === 'no errorObserver') expect(observedWhenRejected).toEqual([]);
    else {
      expect(observedWhenRejected.map(o => o.error.message)).toEqual(['delete failed']);
      expect(observedWhenRejected[0].action).toBeNull();
    }
    expect(rejection?.error.message).toBe('delete failed');
    expect(unhandled).toEqual([]);
  });

Bdd(feature)
  .scenario('If saving the initial-state fails, reset still resets the state, and then rejects.')
  .given('A store with a persistor, and a saved state.')
  .and('The persistor deletes the saved state, but fails to save the initial-state.')
  .and('The store has <Observer>.')
  .when('We call reset with a new initial-state.')
  .then('The store state is the initial-state.')
  .and('The errorObserver got the save error, with a null action, before reset rejected.')
  .and('reset rejects with the save error.')
  .and('There is no unhandled promise rejection.')
  .and('Only an explicit resume retries the failed initial save.')
  .example(val('Observer', 'no errorObserver'))
  .example(val('Observer', 'returns null'))
  .example(val('Observer', 'returns the error'))
  .example(val('Observer', 'returns another error'))
  .run(async (ctx) => {
    const observer: Observer = ctx.example.val('Observer');

    // Given:
    const persistor = new FailingPersistor();
    const { store, observed } = await createStore(persistor, observer);
    store.dispatch(new Increment());
    expect(persistor.savedState?.count).toBe(1);
    persistor.failPersist = 1;
    persistor.record = [];

    // When:
    const { rejection, unhandled, observedWhenRejected } = await resetAndCatch(store, observed);

    // Then:
    expect(store.state.count).toBe(0);
    if (observer === 'no errorObserver') expect(observedWhenRejected).toEqual([]);
    else {
      expect(observedWhenRejected.map(o => o.error.message)).toEqual(['disk full']);
      expect(observedWhenRejected[0].action).toBeNull();
    }
    expect(rejection?.error.message).toBe('disk full');
    expect(unhandled).toEqual([]);
    expect(persistor.record).toEqual(['delete', 'persist 0 (failed)']);
    expect(persistor.savedState).toBeNull();
    store.resumePersistor();
    expect(persistor.record).toEqual(['delete', 'persist 0 (failed)', 'persist 0']);
    expect(persistor.savedState?.count).toBe(0);
  });

Bdd(feature)
  .scenario('If deletion fails, the initial save is skipped even when it would fail too.')
  .given('A store with a persistor, and a saved state.')
  .and('The persistor fails to delete the saved state, and fails to save the initial-state.')
  .and('The store has an errorObserver.')
  .when('We call reset with a new initial-state.')
  .then('The store state is unchanged.')
  .and('The errorObserver receives only the delete error.')
  .and('reset rejects with the delete error.')
  .run(async (_) => {
    // Given:
    const persistor = new FailingPersistor();
    const { store, observed } = await createStore(persistor, 'returns null');
    store.dispatch(new Increment());
    expect(persistor.savedState?.count).toBe(1);
    persistor.failDelete = true;
    persistor.failPersist = 1;
    persistor.record = [];

    // When:
    const { rejection, observedWhenRejected } = await resetAndCatch(store, observed);

    // Then:
    expect(store.state.count).toBe(1);
    expect(observedWhenRejected.map(o => o.error.message)).toEqual(['delete failed']);
    expect(persistor.failPersist).toBe(1);
    expect(rejection?.error.message).toBe('delete failed');
  });

Bdd(feature)
  .scenario('reset rejects with the save error as processed by the persistor wrapError.')
  .given('A store with a persistor that fails to save the initial-state.')
  .and('The persistor wrapError wraps the save error in another error.')
  .when('We call reset.')
  .then('reset rejects with the wrapped error.')
  .run(async (_) => {
    const persistor = new FailingPersistor();
    persistor.wrap = (error: any) => new Error('wrapped: ' + error.message);
    const { store, observed } = await createStore(persistor, 'returns null');
    persistor.failPersist = 1;

    const { rejection } = await resetAndCatch(store, observed);

    expect(rejection?.error.message).toBe('wrapped: disk full');
  });

Bdd(feature)
  .scenario('reset rejects with the original error when wrapError returns null for the initial save.')
  .given('A store with a persistor that fails to save the initial-state.')
  .and('The persistor wrapError returns null.')
  .when('We call reset.')
  .then('reset rejects and the store state is the initial-state.')
  .and('The errorObserver receives the original error.')
  .run(async (_) => {
    const persistor = new FailingPersistor();
    persistor.wrap = () => null;
    const { store, observed } = await createStore(persistor, 'returns null');
    store.dispatch(new Increment());
    persistor.failPersist = 1;

    const { rejection } = await resetAndCatch(store, observed);

    expect(rejection?.error.message).toBe('disk full');
    expect(store.state.count).toBe(0);
    expect(observed.map(o => o.error.message)).toEqual(['disk full']);
  });

Bdd(feature)
  .scenario('reset does not reject when deleteState reports an error with addError instead of throwing.')
  .given('A store with a persistor whose deleteState adds an error with addError, and does not throw.')
  .when('We call reset.')
  .then('reset resolves, and the store state is the initial-state.')
  .and('The errorObserver got the added error.')
  .run(async (_) => {
    const persistor = new FailingPersistor();
    const { store, observed } = await createStore(persistor, 'returns null');
    store.dispatch(new Increment());
    persistor.addErrorOnDelete = true;

    const { rejection } = await resetAndCatch(store, observed);

    expect(rejection).toBeNull();
    expect(store.state.count).toBe(0);
    expect(persistor.savedState?.count).toBe(0);
    expect(observed.map(o => o.error.message)).toEqual(['delete had a problem']);
  });

// ----------------------------------------------

class State {
  constructor(readonly count: number) {
  }
}

class Increment extends KissAction<State> {
  reduce() {
    return new State(this.state.count + 1);
  }
}

async function createStore(persistor: FailingPersistor, observer: Observer)
  : Promise<{ store: Store<State>, observed: any[] }> {
  const observed: any[] = [];
  const store = new Store<State>({
    initialState: new State(0),
    logger: (_: any) => {
    },
    logStateChanges: false,
    persistor,
    errorObserver: (observer === 'no errorObserver') ? undefined
      : (params: any) => {
        observed.push(params);
        if (observer === 'returns null') return null;
        if (observer === 'returns the error') return params.error;
        return new Error('other');
      },
  });
  await store.ready();
  await delayMillis(10); // Waits for the initial-state to be saved.
  return { store, observed };
}

/**
 * Calls reset, and returns how it rejected (or `null` if it resolved), the errors the
 * errorObserver got until then, and the unhandled promise rejections thrown until 30 ms
 * after it finished. Jest itself fails the test when there is an unhandled rejection, so this
 * spies on `Promise.reject`, which the store uses to throw them, and marks them as handled.
 */
async function resetAndCatch(store: Store<State>, observed: any[]) {
  const unhandled: any[] = [];
  const originalReject = Promise.reject;
  const spy = jest.spyOn(Promise, 'reject').mockImplementation((reason?: any) => {
    unhandled.push(reason);
    const rejected = originalReject.call(Promise, reason);
    rejected.catch(() => {});
    return rejected as any;
  });

  let rejection: { error: any } | null = null;
  let observedWhenRejected: any[] = [];
  try {
    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() })
      .catch((error) => {
        rejection = { error };
        observedWhenRejected = [...observed];
      });
    await delayMillis(30);
  } finally {
    spy.mockRestore();
  }
  return { rejection: rejection as { error: any } | null, unhandled, observedWhenRejected };
}

class FailingPersistor extends Persistor<State> {
  savedState: State | null = null;
  record: string[] = [];
  failDelete = false;
  failPersist = 0; // How many saves fail, from now on.
  addErrorOnDelete = false;
  wrap: ((error: any) => any) | null = null;

  async readState(): Promise<State | null> {
    return this.savedState;
  }

  async deleteState() {
    if (this.failDelete) {
      this.record.push('delete (failed)');
      throw new Error('delete failed');
    }
    this.record.push('delete');
    if (this.addErrorOnDelete) this.addError(new Error('delete had a problem'));
    this.savedState = null;
  }

  async persistDifference(_: State | null, newState: State) {
    if (this.failPersist > 0) {
      this.failPersist--;
      this.record.push('persist ' + newState.count + ' (failed)');
      throw new Error('disk full');
    }
    this.record.push('persist ' + newState.count);
    this.savedState = newState;
  }

  wrapError(error: any): any {
    return (this.wrap === null) ? error : this.wrap(error);
  }

  get throttle(): number | null {
    return null;
  }
}
