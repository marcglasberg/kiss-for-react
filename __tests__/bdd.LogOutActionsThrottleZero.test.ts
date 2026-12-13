import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { KissAction, Store } from '../src';

reporter(new FeatureFileReporter());

const feature = new Feature('LogOut with no time to wait for running actions');
const logger = (_: any) => {
};

class State {
  constructor(readonly count: number) {
  }
}

/** An async action that never finishes. */
class NeverFinishes extends KissAction<State> {
  async reduce() {
    await new Promise<void>(() => {
    });
    return null;
  }
}

Bdd(feature)
  .scenario('A reset can finish while an earlier action is still running.')
  .given('An action that never completes.')
  .when('The app resets the store.')
  .then('The new state is available and the store no longer waits for the old action.')
  .run(async () => {
    const store = new Store<State>({ initialState: new State(5), logger });
    store.dispatch(new NeverFinishes());
    expect(store.isWaiting(NeverFinishes)).toBe(true);

    await store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
    expect(store.state.count).toBe(0);
    expect(store.isWaiting(NeverFinishes)).toBe(false);
  });

Bdd(feature)
  .scenario('A logout action can await reset without waiting for itself.')
  .given('A logout action that returns null immediately after reset.')
  .when('The caller waits for the logout action.')
  .then('The store installs the initial state and marks the logout action as aborted.')
  .run(async () => {
    const store = new Store<State>({ initialState: new State(5), logger });
    class Logout extends KissAction<State> {
      async reduce() {
        await this.store.reset({ initialState: new State(0), resetAction: new NoOpResetAction() });
        return null;
      }
    }

    const status = await store.dispatchAndWait(new Logout());
    expect(status.isDispatchAborted).toBe(true);
    expect(store.state.count).toBe(0);
  });
