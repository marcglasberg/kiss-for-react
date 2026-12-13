import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { KissAction, Store, StoreException } from '../src';

reporter(new FeatureFileReporter());

const feature = new Feature('LogOut without a persistor');
const logger = (_: any) => {
};

Bdd(feature)
  .scenario('Without a persistor, reset returns the store state to the given initial-state.')
  .given('A store without a persistor, and a state that was changed by actions.')
  .when('We call reset with a new initial-state.')
  .then('When reset returns, the store state is the initial-state.')
  .run(async (_) => {
    const store = new Store<State>({ initialState: new State(0), logger });
    store.dispatch(new Increment());
    store.dispatch(new Increment());
    expect(store.state.count).toBe(2);

    await store.reset({ initialState: new State(100), resetAction: new NoOpResetAction() });

    expect(store.state.count).toBe(100);
  });

Bdd(feature)
  .scenario('A store without a persistor starts the new action on the given state.')
  .given('A store with a count of five.')
  .when('The store resets to ten with an action that increments the count.')
  .then('The count is eleven.')
  .run(async () => {
    const store = new Store<State>({ initialState: new State(5), logger });
    await store.reset({ initialState: new State(10), resetAction: new Increment() });
    expect(store.state.count).toBe(11);
  });

Bdd(feature)
  .scenario('Without a persistor, during reset the store does not accept new actions. After reset it does.')
  .given('A store without a persistor.')
  .when('We dispatch an action while reset is running.')
  .then('Dispatch throws a StoreException without running the action.')
  .and('Actions dispatched after reset returns are accepted.')
  .run(async (_) => {
    const store = new Store<State>({ initialState: new State(5), logger });

    const resetPromise = store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });

    expect(() => store.dispatch(new Increment())).toThrow(StoreException);
    expect(store.state.count).toBe(5);

    await resetPromise;
    expect(store.state.count).toBe(0);

    store.dispatch(new Increment());
    expect(store.state.count).toBe(1);
  });

Bdd(feature)
  .scenario('Without a persistor, reset clears the internal action props, so fresh actions run again.')
  .given('A store without a persistor.')
  .and('An action with fresh, that was dispatched, and whose data is still fresh.')
  .when('We call reset.')
  .and('The action with fresh is dispatched again.')
  .then('It runs again, even though its fresh period has not ended.')
  .run(async (_) => {
    const store = new Store<State>({ initialState: new State(0), logger });

    store.dispatch(new LoadFresh(1));
    store.dispatch(new LoadFresh(10)); // Aborted, since it's still fresh.
    expect(store.state.count).toBe(1);

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });

    store.dispatch(new LoadFresh(100));
    expect(store.state.count).toBe(100);
  });

class State {
  constructor(readonly count: number) {
  }
}

class Increment extends KissAction<State> {
  reduce() {
    return new State(this.state.count + 1);
  }
}

// Adds `value` to the count, and keeps its data fresh for 5 seconds.
class LoadFresh extends KissAction<State> {
  fresh = 5000;

  constructor(readonly value: number) {
    super();
  }

  reduce() {
    return new State(this.state.count + this.value);
  }
}
