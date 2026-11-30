import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import React, { Suspense } from 'react';
import TestRenderer, { act, ReactTestRenderer } from 'react-test-renderer';
import { configureActions, Store, StoreProvider, useIsWaiting, useIsFailed, useExceptionFor, useClearExceptionFor, useStore, useSuspense, UserException } from '../src';

reporter(new FeatureFileReporter());
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });
const feature = new Feature('Function action hooks');
type State = { count: number };
const createAction = configureActions<State>();

Bdd(feature)
  .scenario('Status hooks, the dispatcher facade, and Suspense share factory identity before its first invocation.')
  .given('A rendered component observing an uncalled factory with required arguments.')
  .when('The action starts, finishes with a user exception, and has its exception cleared.')
  .then('The component suspends while waiting and all status hooks update for the same factory.')
  .run(async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>(resolve => release = resolve);
    const Load = (key: string) => { calls++; return createAction({ type: Load,
      get statusKey(): string { return key; },
      async reduce(): Promise<null> { await gate; throw new UserException('failed'); },
    }); };
    const store = new Store<State>({ initialState: { count: 0 }, logger: () => {} });
    let clear!: ReturnType<typeof useClearExceptionFor>;
    let facade!: ReturnType<typeof useStore>;
    function Status() {
      facade = useStore(); clear = useClearExceptionFor();
      const waiting = useIsWaiting([Load], { statusKey: 'A' });
      const failed = useIsFailed(Load, { statusKey: 'A' });
      const error = useExceptionFor(Load, { statusKey: 'A' });
      return React.createElement('p', null, `${waiting}:${failed}:${error?.message ?? ''}`);
    }
    function Content() { useSuspense([Load], { throwErrors: false }); return React.createElement('span', null, 'ready'); }
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(StoreProvider<State>, { store, children: [
        React.createElement(Status),
        React.createElement(Suspense, { fallback: React.createElement('i', null, 'loading') }, React.createElement(Content)),
      ] }));
    });
    expect(calls).toBe(0);
    let pending!: ReturnType<typeof store.dispatchAndWait>;
    await act(async () => { const { dispatchAndWait } = facade; pending = dispatchAndWait(Load('A')); });
    expect(renderer.root.findByType('p').children).toEqual(['true:false:']);
    expect(renderer.root.findByType('i').children).toEqual(['loading']);
    await act(async () => { release(); await pending; });
    expect(renderer.root.findByType('p').children).toEqual(['false:true:failed']);
    expect(renderer.root.findByType('span').children).toEqual(['ready']);
    await act(async () => { clear([Load], { statusKey: 'A' }); });
    expect(renderer.root.findByType('p').children).toEqual(['false:false:']);
    expect(calls).toBe(1);
    await act(async () => renderer.unmount()); await store.dispose();
  });
