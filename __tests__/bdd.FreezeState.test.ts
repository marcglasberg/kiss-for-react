import { expect, jest } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { createStore, KissAction, PersistorDummy, Store, UpdateStateAction } from '../src';

reporter(new FeatureFileReporter());

const feature = new Feature('Freeze state');

Bdd(feature)
  .scenario('The store decides whether to freeze state once, when it starts.')
  .given('NODE_ENV is <Mode> and freezeState is <Option>.')
  .when('The store starts and an action replaces the state after the environment changes.')
  .then('Both the initial and replacement states have frozen status <Frozen>.')
  .example(val('Mode', 'development'), val('Option', 'omitted'), val('Frozen', true))
  .example(val('Mode', 'production'), val('Option', 'omitted'), val('Frozen', false))
  .example(val('Mode', 'test'), val('Option', 'omitted'), val('Frozen', true))
  .example(val('Mode', 'test'), val('Option', false), val('Frozen', false))
  .example(val('Mode', 'test'), val('Option', true), val('Frozen', true))
  .example(val('Mode', 'unknown'), val('Option', 'omitted'), val('Frozen', false))
  .example(val('Mode', 'development'), val('Option', false), val('Frozen', false))
  .example(val('Mode', 'production'), val('Option', true), val('Frozen', true))
  .example(val('Mode', 'unknown'), val('Option', true), val('Frozen', true))
  .run(async (ctx) => {
    const mode: string = ctx.example.val('Mode');
    const option: boolean | 'omitted' = ctx.example.val('Option');
    const frozen: boolean = ctx.example.val('Frozen');
    const options = option === 'omitted' ? {} : { freezeState: option };
    const initialState = { item: {} };
    const next = { item: {} };
    const env = jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: mode });
    try {
      const store = createStore({ initialState, ...options, logger: null });
      process.env.NODE_ENV = frozen ? 'production' : 'development';
      store.dispatchSync(new UpdateStateAction(() => next));

      expect(store.state).toBe(next);
      for (const state of [initialState, next]) {
        expect(Object.isFrozen(state)).toBe(frozen);
        expect(Object.isFrozen(state.item)).toBe(frozen);
      }
    } finally {
      env.restore();
    }
  });

Bdd(feature)
  .scenario('React Native supplies the development flag even without Node.js.')
  .given('The app has no process global and __DEV__ is <Flag>.')
  .when('The store starts without a freezeState option.')
  .then('The state has frozen status <Frozen>.')
  .example(val('Flag', true), val('Frozen', true))
  .example(val('Flag', false), val('Frozen', false))
  .example(val('Flag', 'absent'), val('Frozen', false))
  .run(async (ctx) => {
    const flag: boolean | 'absent' = ctx.example.val('Flag');
    const initialState = { item: {} };
    const globals = globalThis as typeof globalThis & { __DEV__?: boolean };
    const previous = Object.getOwnPropertyDescriptor(globals, '__DEV__');
    const node = jest.replaceProperty(globalThis, 'process', undefined as unknown as NodeJS.Process);
    try {
      if (flag === 'absent') delete globals.__DEV__;
      else globals.__DEV__ = flag;
      new Store({ initialState });
    } finally {
      node.restore();
      if (previous) Object.defineProperty(globals, '__DEV__', previous);
      else delete globals.__DEV__;
    }

    expect(Object.isFrozen(initialState.item)).toBe(ctx.example.val('Frozen'));
  });

Bdd(feature)
  .scenario('A store with freezing disabled does no work to freeze states.')
  .given('The app is in development and freezeState is <Option>.')
  .when('The store starts and an action replaces the state.')
  .then('The store neither checks nor freezes either state.')
  .example(val('Option', 'false'))
  .example(val('Option', 'the string true'))
  .run(async (ctx) => {
    const option = ctx.example.val('Option');
    const freezeState = option === 'false' ? false : 'true' as unknown as boolean;
    let checks = 0;
    const makeState = () => new Proxy({ items: [] }, {
      isExtensible(target) { checks++; return Reflect.isExtensible(target); },
      ownKeys(target) { checks++; return Reflect.ownKeys(target); },
      preventExtensions(target) { checks++; return Reflect.preventExtensions(target); },
    });
    const initialState = makeState();
    const next = makeState();

    const env = jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'development' });
    try {
      const store = createStore({ initialState, freezeState, logger: null });
      store.dispatchSync(new UpdateStateAction(() => next));

      expect(store.state).toBe(next);
      expect(checks).toBe(0);
      expect(Object.isFrozen(initialState.items)).toBe(false);
      expect(Object.isFrozen(next.items)).toBe(false);
    } finally {
      env.restore();
    }
  });

Bdd(feature)
  .scenario('The store freezes the initial state in place before the first action.')
  .given('A state class contains an array of objects and a reference to itself.')
  .when('The store starts with freezeState enabled.')
  .then('The original instance, array and items are frozen.')
  .run(async () => {
    class State {
      items = [{ count: 1 }];
      self = this;
    }
    const initialState = new State();

    const store = new Store({ initialState, freezeState: true });

    expect(store.state).toBe(initialState);
    expect(Object.isFrozen(initialState)).toBe(true);
    expect(Object.isFrozen(initialState.items)).toBe(true);
    expect(() => initialState.items[0].count++).toThrow(TypeError);
  });

Bdd(feature)
  .scenario('Observers receive frozen states from synchronous and asynchronous actions.')
  .given('A store with freezeState enabled and a state observer.')
  .when('A synchronous action and then an asynchronous action each return a new state.')
  .then('Both states and their nested objects are frozen when the observer receives them.')
  .run(async () => {
    type State = { item: { count: number } };
    class Increment extends KissAction<State> {
      async reduce() {
        return (state: State) => ({ item: { count: state.item.count + 1 } });
      }
    }
    const observed: boolean[] = [];
    const store = createStore<State>({
      initialState: { item: { count: 0 } }, freezeState: true, logger: null,
      stateObserver: (_action, _prev, next) => {
        observed.push(Object.isFrozen(next) && Object.isFrozen(next.item));
      },
    });

    store.dispatchSync(new UpdateStateAction(() => ({ item: { count: 1 } })));
    await store.dispatchAndWait(new Increment());

    expect(store.state.item.count).toBe(2);
    expect(observed).toEqual([true, true]);
  });

Bdd(feature)
  .scenario('Freezing visits only data properties and stops at already frozen objects.')
  .given('A state has a getter, hidden and symbol properties, and a shallowly frozen object.')
  .when('The store freezes the state.')
  .then('The hidden and symbol values are frozen without calling the getter.')
  .and('The contents of the previously frozen object remain untouched.')
  .run(async () => {
    let reads = 0;
    const key = Symbol();
    const hidden = {};
    const initialState = {
      get computed() { reads++; return {}; },
      [key]: {},
      shared: Object.freeze({ child: {} }),
    };
    Object.defineProperty(initialState, 'hidden', { value: hidden });

    new Store({ initialState, freezeState: true });

    expect(reads).toBe(0);
    expect(Object.isFrozen(hidden)).toBe(true);
    expect(Object.isFrozen(initialState[key])).toBe(true);
    expect(Object.isFrozen(initialState.shared.child)).toBe(false);
  });

Bdd(feature)
  .scenario('The store freezes objects in maps and sets and skips nonempty typed arrays.')
  .given('A map and a set hold objects, and the state also contains binary data.')
  .when('The store starts with freezeState enabled.')
  .then('The map keys, values and set elements are frozen and the binary data is still available.')
  .run(async () => {
    const key = {};
    const value = {};
    const element = {};
    const initialState = {
      map: new Map([[key, value]]), set: new Set([element]), bytes: new Uint8Array([7]),
    };

    const store = new Store({ initialState, freezeState: true });

    expect(store.state.bytes[0]).toBe(7);
    for (const object of [initialState.map, initialState.set, key, value, element])
      expect(Object.isFrozen(object)).toBe(true);
  });

Bdd(feature)
  .scenario('The store freezes restored and reset states.')
  .given('A store with freezeState enabled and a saved state.')
  .when('The store restores the saved state and is later reset.')
  .then('Both replacement states and their nested objects are frozen.')
  .run(async () => {
    const restored = { item: {} };
    const replacement = { item: {} };
    const persistor = new PersistorDummy<typeof restored>();
    persistor.readState = async () => restored;

    const store = new Store<typeof restored>({
      initialState: { item: {} }, persistor, freezeState: true, logger: null,
    });
    await store.ready();
    expect(store.state).toBe(restored);
    await store.reset({
      initialState: replacement,
      resetAction: new UpdateStateAction<typeof restored>(() => null),
    });

    expect(store.state).toBe(replacement);
    for (const state of [restored, replacement]) {
      expect(Object.isFrozen(state)).toBe(true);
      expect(Object.isFrozen(state.item)).toBe(true);
    }
  });
