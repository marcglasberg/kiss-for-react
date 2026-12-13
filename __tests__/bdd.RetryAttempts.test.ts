/** @jest-environment jsdom */
import { afterEach, beforeEach, expect, jest } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import React, { act } from 'react';
import { renderToString } from 'react-dom/server';
import {
  configureActions, KissAction, OptimisticCommand, Store, StoreProvider, useRetryAttempts, UserException,
} from '../src';
import { NoOpResetAction } from './fixtures/NoOpResetAction';
import { failOnConsoleErrors, hydrate, mount, unmountAll, useCommitProbe } from './fixtures/dom';

reporter(new FeatureFileReporter());
const feature = new Feature('Retry attempts');

failOnConsoleErrors();
beforeEach(() => { jest.useFakeTimers(); });
afterEach(unmountAll);
afterEach(() => { jest.useRealTimers(); });

const newStore = () => new Store<number>({ initialState: 0, logger: () => {} });

abstract class Load extends KissAction<number> {}

class LoadUser extends Load {
  constructor(readonly id: number, readonly failures: number, delay = 100) {
    super();
    this.retry = { initialDelay: delay, multiplier: 1 };
  }

  get scopeKey() { return { id: this.id }; }

  async reduce() {
    if (this.attempts < this.failures) throw new UserException('Failed to load.');
    return (state: number) => state + 1;
  }
}

Bdd(feature)
  .scenario('The retry number changes when the wait for each retry starts.')
  .given('An action that fails twice and succeeds on its second retry.')
  .when('The action runs without changing the state until it succeeds.')
  .then('The retry number is 0 at first, then 1 and 2 during the waits and retries.')
  .and('It returns to 0 when the action succeeds.')
  .run(async () => {
    const store = newStore();
    const duringReduce: number[] = [];
    class RecordAttempts extends LoadUser {
      async reduce() {
        duringReduce.push(this.store.retryAttempts(LoadUser));
        return super.reduce();
      }
    }
    const statusChanged = jest.fn();
    const unsubscribe = store._subscribeStatus(statusChanged);
    const pending = store.dispatchAndWait(new RecordAttempts(1, 2));
    expect(store.retryAttempts(LoadUser)).toBe(0);
    statusChanged.mockClear();
    await jest.advanceTimersByTimeAsync(0);
    expect(store.retryAttempts(LoadUser)).toBe(1);
    await jest.advanceTimersByTimeAsync(100);
    expect(store.retryAttempts(LoadUser)).toBe(2);
    expect(statusChanged).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(100);
    await pending;
    unsubscribe();
    expect(duringReduce).toEqual([0, 1, 2]);
    expect(store.state).toBe(1);
    expect(store.retryAttempts(LoadUser)).toBe(0);
  });

Bdd(feature)
  .scenario('Concurrent actions report the highest retry number within the requested scope.')
  .given('One user needs two retries and another needs one slower retry.')
  .when('Both loads run and the first user finishes before the second.')
  .then('The overall retry number drops from 2 to 1 and then to 0.')
  .and('Each scope reports only its own retries, including those of subclasses.')
  .run(async () => {
    const store = newStore();
    const all: number[] = [], first: number[] = [], second: number[] = [];
    function Record({ id, results }: { id?: number, results: number[] }) {
      const count = useRetryAttempts(Load, id === undefined ? undefined : { scopeKey: { id } });
      useCommitProbe(results, () => count);
      return null;
    }
    await mount(React.createElement(StoreProvider<number>, {
      store, children: React.createElement(React.Fragment, null,
        React.createElement(Record, { results: all }),
        React.createElement(Record, { id: 1, results: first }),
        React.createElement(Record, { id: 2, results: second })),
    }));
    await act(async () => { store.dispatch(new LoadUser(1, 2)); });
    await act(async () => { await jest.advanceTimersByTimeAsync(100); });
    await act(async () => { store.dispatch(new LoadUser(2, 1, 300)); });
    expect(store.retryAttempts(LoadUser)).toBe(2);
    expect(store.retryAttempts(LoadUser, { scopeKey: { id: 2 } })).toBe(1);
    expect(store.retryAttempts(LoadUser, { scopeKey: { id: 3 } })).toBe(0);
    await act(async () => { await jest.advanceTimersByTimeAsync(100); });
    expect(store.retryAttempts(LoadUser)).toBe(1);
    await act(async () => { await jest.advanceTimersByTimeAsync(200); });
    expect(all).toEqual([0, 1, 2, 1, 0]);
    expect(first).toEqual([0, 1, 2, 0]);
    expect(second).toEqual([0, 1, 0]);
  });

Bdd(feature)
  .scenario('A failure only counts if the action will retry.')
  .given('An action that stops because of {Reason}.')
  .when('The first attempt fails.')
  .then('The retry number stays at 0 even while the action processes the error.')
  .example(val('Reason', 'no retry configuration'))
  .example(val('Reason', 'maxRetries'))
  .example(val('Reason', 'shouldRetry'))
  .run(async ctx => {
    const store = newStore();
    const reason = ctx.example.val('Reason');
    const counts: number[] = [];
    class Fail extends KissAction<number> {
      async reduce(): Promise<null> { throw new UserException('Failed.'); }
      shouldRetry() {
        counts.push(this.store.retryAttempts(Fail));
        return false;
      }
      after() { counts.push(this.store.retryAttempts(Fail)); }
    }
    const action = new Fail();
    if (reason !== 'no retry configuration') action.retry = { maxRetries: reason === 'maxRetries' ? 0 : 1 };
    await store.dispatchAndWait(action);
    expect(action.status.isCompletedFailed).toBe(true);
    expect(counts).toEqual(reason === 'shouldRetry' ? [0, 0] : [0]);
    expect(store.retryAttempts(Fail)).toBe(0);
  });

Bdd(feature)
  .scenario('Retries while offline count only for the action that needs the connection.')
  .given('An action that retries until it has internet and an unrelated action without retry.')
  .when('Both actions run while the app is offline.')
  .then('Only the action waiting for internet reports a retry.')
  .and('Its retry number returns to 0 after it reconnects and succeeds.')
  .run(async () => {
    const store = newStore();
    let online = false;
    class SyncData extends KissAction<number> {
      unlimitedRetryCheckInternet = { initialDelay: 100 };
      async hasInternet() { return online; }
      async reduce() { return null; }
    }
    class ReadCache extends KissAction<number> {
      async reduce() { return null; }
    }
    const pending = store.dispatchAndWait(new SyncData());
    await jest.advanceTimersByTimeAsync(0);
    const reading = store.dispatchAndWait(new ReadCache());
    expect(store.isWaiting(ReadCache)).toBe(true);
    expect(store.retryAttempts(ReadCache)).toBe(0);
    expect(store.retryAttempts(SyncData)).toBe(1);
    online = true;
    await jest.advanceTimersByTimeAsync(100);
    await Promise.all([pending, reading]);
    expect(store.retryAttempts(SyncData)).toBe(0);
  });

Bdd(feature)
  .scenario('An optimistic command stops reporting retries after the last failure.')
  .given('An optimistic command with one retry that always fails.')
  .when('The command retries and rolls back the optimistic update.')
  .then('The retry number stays at 1 through rollback and returns to 0 on completion.')
  .run(async () => {
    const store = newStore();
    const counts: number[] = [];
    class Save extends OptimisticCommand<number, number> {
      retry = { maxRetries: 1, initialDelay: 100 };
      optimisticValue() { return 1; }
      getValueFromState(state: number) { return state; }
      applyValueToState(_: number, value: number) {
        counts.push(this.store.retryAttempts(Save));
        return value;
      }
      async sendCommandToServer() { throw new UserException('Failed.'); }
    }
    const pending = store.dispatchAndWait(new Save());
    await jest.advanceTimersByTimeAsync(0);
    expect(store.retryAttempts(Save)).toBe(1);
    await jest.advanceTimersByTimeAsync(100);
    await pending;
    expect(counts).toEqual([0, 1]);
    expect(store.state).toBe(0);
    expect(store.retryAttempts(Save)).toBe(0);
  });

Bdd(feature)
  .scenario('Stopping a function action clears its retry number.')
  .given('A function action waiting for a retry.')
  .when('The wait ends because of {Event}.')
  .then('The retry number returns to 0.')
  .example(val('Event', 'abort'))
  .example(val('Event', 'reset'))
  .example(val('Event', 'shutdown'))
  .run(async ctx => {
    const store = newStore();
    const createAction = configureActions<number>();
    const Fetch = () => createAction({
      type: Fetch, retry: { initialDelay: 100 },
      async reduce(): Promise<null> { throw new UserException('Failed.'); },
    });
    const pending = store.dispatchAndWait(Fetch());
    await jest.advanceTimersByTimeAsync(0);
    expect(store.retryAttempts(Fetch)).toBe(1);
    switch (ctx.example.val('Event')) {
      case 'abort': store.abort(Fetch); break;
      case 'reset': await store.reset({ initialState: 0, resetAction: new NoOpResetAction<number>() }); break;
      case 'shutdown': await store.shutdown(); break;
    }
    await pending;
    expect(store.retryAttempts(Fetch)).toBe(0);
  });

Bdd(feature)
  .scenario('The retry number updates after hydration.')
  .given('A live store waiting for a retry.')
  .when('The server renders a component that reads the retry number.')
  .then('The server reports 0 while the live store reports 1.')
  .and('The client picks up the retry and its completion without a hydration error.')
  .run(async () => {
    const store = newStore();
    const pending = store.dispatchAndWait(new LoadUser(1, 1));
    await jest.advanceTimersByTimeAsync(0);
    function Count() { return String(useRetryAttempts(LoadUser)); }
    const element = React.createElement(StoreProvider<number>, {
      store, children: React.createElement(Count),
    });
    const html = renderToString(element);
    expect(html).toBe('0');
    expect(store.retryAttempts(LoadUser)).toBe(1);
    const client = await hydrate(html, element);
    expect(client.recoverableErrors).toEqual([]);
    expect(client.text()).toBe('1');
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
      await pending;
    });
    expect(client.text()).toBe('0');
  });
