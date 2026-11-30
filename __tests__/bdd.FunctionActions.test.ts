import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { configureActions, createAction as directAction, KissAction, Store, StoreException, UserException, AsyncReducer, Poll, Persistor } from '../src';

reporter(new FeatureFileReporter());
const feature = new Feature('Function actions');
type State = { count: number };
const createAction = configureActions<State>();
const newStore = () => new Store<State>({ initialState: { count: 0 }, logger: () => {} });
class Gate {
  open!: () => void;
  readonly promise = new Promise<void>(resolve => this.open = resolve);
}
const Increment = (amount: number) => createAction({
  type: Increment, amount,
  add(multiplier = 1) { return this.state.count + this.amount * multiplier; },
  reduce(): State { return { count: this.add() }; },
});
class ClassIncrement extends KissAction<State> {
  constructor(readonly amount = 1) { super(); }
  reduce() { return { count: this.state.count + this.amount }; }
}

Bdd(feature)
  .scenario('The typed factory reference is available as non-enumerable instance metadata.')
  .given('A function action that reads its own type through this.')
  .when('The action is created and its reducer reads that reference.')
  .then('The reference is the original factory and does not appear among enumerable payload fields.')
  .run(async () => {
    let identity: unknown;
    const Identify = () => createAction({type:Identify,
      reduce(): null {identity = this.type; return null;},
    });
    const action = Identify(), store = newStore();
    expect(Object.keys(action)).not.toContain('type');
    store.dispatchSync(action);
    expect(identity).toBe(Identify);
    expect(action.constructor).not.toBe(Identify);
    await store.dispose();
  });

Bdd(feature)
  .scenario('Function action errors keep observer identity and after-error behavior.')
  .given('Actions that fail in before, reduce, or after, with store observers installed.')
  .when('Each action runs through the normal dispatch pipeline.')
  .then('Observers receive the executed instance, wrapped failures are recorded, and after errors do not undo state.')
  .run(async () => {
    for (const stage of ['before', 'reduce', 'after']) {
      const observed: KissAction<State>[] = [], errors: unknown[] = [], trace: string[] = [];
      const store = new Store<State>({initialState:{count:0}, logger:()=>{},
        actionObserver(action) {observed.push(action);},
        stateObserver(action) {observed.push(action);},
        errorObserver({action, error}) {if (action) observed.push(action); errors.push(error); return error;},
      });
      const Fails = () => createAction({type:Fails,
        before() {trace.push('before'); if (stage === 'before') throw new Error(stage);},
        reduce(): State {trace.push('reduce'); if (stage === 'reduce') throw new Error(stage); return {count:1};},
        wrapError(error) {trace.push('wrap'); return new UserException(String(error));},
        after() {trace.push('after'); if (stage === 'after') throw new Error(stage);},
      });
      const action = Fails();
      await store.dispatchAndWait(action);
      expect(observed.length).toBeGreaterThanOrEqual(2);
      expect(observed.every(instance => instance === action)).toBe(true);
      expect(trace).toContain('after');
      expect(store.state.count).toBe(stage === 'after' ? 1 : 0);
      expect(store.isFailed(Fails)).toBe(stage !== 'after');
      expect(errors).toHaveLength(stage === 'after' ? 0 : 1);
      if (stage !== 'after') expect(store.exceptionFor(Fails)?.message).toContain(stage);
      await store.dispose();
    }
  });

Bdd(feature)
  .scenario('Function actions can be cancelled before dispatch and during before.')
  .given('An action already cancelled and another action waiting in its before method.')
  .when('The actions are dispatched and the waiting factory is cancelled.')
  .then('Neither reducer changes state and both instances report cancellation.')
  .run(async () => {
    const store = newStore(), gate = new Gate();
    let reduced = 0;
    const Pending = () => createAction({type:Pending,
      async before() {await gate.promise;},
      reduce(): State {reduced++; return {count:1};},
    });
    const early = Pending(); early.abort();
    await store.dispatchAndWait(early);
    const later = Pending(), completion = store.dispatchAndWait(later);
    expect(store.isWaiting(Pending)).toBe(true);
    store.abort(Pending); gate.open(); await completion;
    expect(early.isAborted).toBe(true);
    expect(later.isAborted).toBe(true);
    expect(reduced).toBe(0);
    expect(store.state.count).toBe(0);
    await store.dispose();
  });

Bdd(feature)
  .scenario('Direct creators share lifecycle behavior and factory identity with configured creators.')
  .given('A direct async factory, a configured factory, and a class action in one store.')
  .when('A wait is registered before factory invocation and all three forms are dispatched.')
  .then('The original instance completes the wait and all state changes use the same lifecycle.')
  .run(async () => {
    const gate = new Gate();
    let calls = 0;
    const Direct = (amount: number): KissAction<State> => {
      calls++;
      return directAction({type: Direct, amount,
        helper() {return this.amount * 2;},
        get doubled(): number {return this.helper();},
        async before() {await this.dispatchAndWait(Increment(1));},
        async reduce(): AsyncReducer<State> {await gate.promise; return state => ({count: state.count + this.doubled});},
      });
    };
    const NoChange = (): KissAction<State> => directAction({type:NoChange, reduce():null {return null;}});
    const store = newStore();
    expect(store.isWaiting(Direct)).toBe(false);
    const finished = store.waitAnyActionTypeFinishes([Direct]);
    expect(calls).toBe(0);
    const first = Direct(3);
    const second = Direct(8);
    expect(first).toBeInstanceOf(KissAction);
    expect(first).not.toBe(second);
    expect(first.constructor).toBe(second.constructor);
    const dispatched = store.dispatchAndWait(first);
    await Promise.resolve();
    expect(store.isWaiting(Direct)).toBe(true);
    store.dispatchSync(new ClassIncrement(2));
    store.dispatchSync(NoChange());
    gate.open();
    await dispatched;
    expect(await finished).toBe(first);
    expect(store.state).toEqual({count:9});
    expect(store.isWaiting(Direct)).toBe(false);
    // Both creators resolve exactly the same factory identity, even when queried first.
    const sameType = createAction({type:Direct, reduce():null {return null;}});
    expect(sameType.constructor).toBe(first.constructor);
    store.dispose();
  });

Bdd(feature)
  .scenario('Action creation does not capture state before the store is ready.')
  .given('An action created before a store loads its persisted state.')
  .when('The store finishes loading and then dispatches that action.')
  .then('Both the reducer and initialState use the loaded state and resource cleanup still works.')
  .run(async () => {
    const gate = new Gate();
    class Persistence extends Persistor<State> {
      async readState() { await gate.promise; return {count: 10}; }
      async deleteState() {}
      async persistDifference() {}
      get throttle(): null { return null; }
    }
    const action = Increment(3);
    const store = new Store<State>({initialState: {count: 0}, persistor: new Persistence(), logger: () => {}});
    expect(store.state.count).toBe(0);
    gate.open(); await store.ready(); store.dispatchSync(action);
    expect(action.initialState.count).toBe(10);
    expect(store.state.count).toBe(13);
    await store.dispose();
  });

Bdd(feature)
  .scenario('Extracted ordinary methods lose their receiver and enclosing arrows preserve it.')
  .given('A custom method that reads an instance field.')
  .when('The reducer calls the method normally, as an extracted function, and through an enclosing arrow.')
  .then('The normal call and arrow use the instance and the extracted call has no receiver.')
  .run(async () => {
    const Read = () => createAction({ type: Read, amount: 3,
      read() { return this.amount; },
      reduce(): State {
        const extracted = this.read;
        expect(() => extracted()).toThrow(TypeError);
        expect([0].map(() => this.read())).toEqual([3]);
        return {count: this.read()};
      },
    });
    const store = newStore(); store.dispatchSync(Read()); expect(store.state.count).toBe(3);
  });

Bdd(feature)
  .scenario('Mixed type queries preserve class subclass matching and exact failure identity.')
  .given('A pending subclass action and a function factory in the same readonly type list.')
  .when('The subclass finishes with an error and type queries inspect its parent.')
  .then('Waiting includes subclasses, but failure queries and exact waits do not replace constructor identity.')
  .run(async () => {
    const gate = new Gate();
    class Base extends KissAction<State> {
      async reduce(): Promise<null> { await gate.promise; throw new UserException('subclass'); }
    }
    class Child extends Base {}
    const store = newStore(), child = new Child();
    const pending = store.dispatchAndWait(child);
    const types: readonly [typeof Increment, typeof Base] = [Increment, Base];
    expect(store.isWaiting(types)).toBe(true);
    expect(await store.waitActionType(Base, {completeImmediately:true})).toBe(null);
    gate.open(); await pending;
    expect(store.isFailed(Base)).toBe(false);
    expect(store.exceptionFor(Child)?.message).toBe('subclass');
    store.clearExceptionFor(Base); expect(store.isFailed(Child)).toBe(true);
    store.clearExceptionFor(Child); expect(store.isFailed(Child)).toBe(false);
  });

Bdd(feature)
  .scenario('Custom methods and accessors use the real action and retain per-instance data.')
  .given('Two actions from one factory with custom fields, methods, and a getter with a setter.')
  .when('The actions are described and dispatched to different stores.')
  .then('Getters run only when read, methods use the real receiver, and the instances remain independent.')
  .run(async () => {
    let reads = 0;
    const receivers: object[] = [];
    const Add = (amount: number) => createAction({
      type: Add, amount,
      get doubled(): number { reads++; receivers.push(this); return this.amount * 2; },
      set doubled(value) { this.amount = value / 2; },
      helper() { receivers.push(this); return this.amount; },
      reduce(): State {
        this.doubled = this.helper() * 2;
        return { count: this.state.count + this.doubled };
      },
    });
    const a = Add(2), b = Add(3), first = newStore(), second = newStore();
    expect(a).toBeInstanceOf(KissAction);
    expect(a).not.toBe(b);
    expect(a.constructor).toBe(b.constructor);
    expect(a.toString()).toBe('Add()');
    expect(reads).toBe(0);
    first.dispatchSync(a); second.dispatchSync(b);
    expect(first.state.count).toBe(4);
    expect(second.state.count).toBe(6);
    expect(receivers).toEqual([a, a, b, b]);
    expect(reads).toBe(2);
    expect(() => first.dispatch(a)).toThrow(StoreException);
  });

Bdd(feature)
  .scenario('State stays live across awaits while initialState and closures belong to one dispatch.')
  .given('Two pending actions created before dispatch and another action that changes the state.')
  .when('Each pending action finishes and dispatches a class action.')
  .then('Each callback sees current state and its own arguments, while initialState keeps its dispatch snapshot.')
  .run(async () => {
    const snapshots: number[][] = [];
    const Load = (amount: number, gate: Gate) => {
      let local = amount;
      return createAction({
        type: Load,
        async reduce(): AsyncReducer<State> {
          await gate.promise;
          local++;
          snapshots.push([this.initialState.count, this.state.count, local]);
          this.dispatchSync(new ClassIncrement());
          return state => ({ count: state.count + local });
        },
      });
    };
    const store = newStore(), a = new Gate(), b = new Gate();
    const action = Load(2, a);
    store.dispatchSync(Increment(4));
    const first = store.dispatchAndWait(action), second = store.dispatchAndWait(Load(5, b));
    store.dispatchSync(Increment(10));
    a.open(); await first; b.open(); await second;
    expect(snapshots).toEqual([[4, 14, 3], [4, 18, 6]]);
    expect(store.state.count).toBe(25);
    expect(action.initialState.count).toBe(4);
  });

Bdd(feature)
  .scenario('Factories identify actions before their first call without executing application code.')
  .given('A factory with required arguments and a wait registered before any action exists.')
  .when('The action is created, queried through readonly mixed lists, and cancelled.')
  .then('Queries never call the factory, Suspense reuses its promise, and waits return the original instance.')
  .run(async () => {
    let calls = 0;
    const Load = (key: string, gate: Gate) => {
      calls++;
      return createAction({ type: Load,
        get statusKey(): string { return key; },
        async reduce(): Promise<null> { await gate.promise; return null; },
      });
    };
    const store = newStore();
    const types: readonly [typeof Load, typeof ClassIncrement] = [Load, ClassIncrement];
    expect(store.isWaiting(types)).toBe(false);
    expect(store.isFailed(types)).toBe(false);
    expect(store.exceptionFor(types)).toBe(null);
    store.clearExceptionFor(types); store.abort(types);
    expect(store._suspenseValue(types, undefined)).toBe(null);
    const finish = store.waitAnyActionTypeFinishes(types);
    expect(calls).toBe(0);
    const gate = new Gate(), action = Load('A', gate);
    const pending = store.dispatchAndWait(action);
    const all = store.waitAllActionTypes(types), one = store.waitActionType(Load);
    expect(store.isWaiting(Load, { statusKey: 'A' })).toBe(true);
    expect(store.isWaiting(Load, { statusKey: 'B' })).toBe(false);
    const suspense = store._suspenseValue(types, 'A');
    expect(suspense).toBeInstanceOf(Promise);
    expect(store._suspenseValue([...types], 'A')).toBe(suspense);
    store.abort(types, { statusKey: 'A' }); gate.open(); await pending;
    expect(await finish).toBe(action);
    expect(await one).toBe(action);
    await all; await suspense;
    expect(action.isAborted).toBe(true);
    expect(store._suspenseValue(types, 'A')).toBe(null);
    expect(calls).toBe(1);
    expect(types).toEqual([Load, ClassIncrement]);
    expect(store.isWaiting([])).toBe(false);
    expect(store.exceptionFor([])).toBe(null);
  });

Bdd(feature)
  .scenario('Mocks can be registered before creation and can replace or suppress function and class actions.')
  .given('A factory that records calls and a mock installed before its first call.')
  .when('The mock is replaced, removed, and cleared, and class actions dispatch function actions.')
  .then('Mocks receive actual instances and each registration affects only the selected action type.')
  .run(async () => {
    let calls = 0;
    const Add = (amount: number) => { calls++; return createAction({ type: Add, reduce(): State { return { count: this.state.count + amount }; } }); };
    const store = newStore();
    let received: KissAction<State> | undefined;
    store.mocks.add(Add, action => { received = action; return new ClassIncrement(7); });
    expect(calls).toBe(0);
    const action = Add(99); store.dispatchSync(action);
    expect(received).toBe(action);
    expect(store.state.count).toBe(7);
    expect(store.mocks.get(Add)).toBeDefined();
    store.mocks.add(Add, null); store.dispatch(Add(99));
    expect(store.state.count).toBe(7);
    store.mocks.remove(Add); store.dispatchSync(Add(2));
    store.mocks.add(ClassIncrement, action => Add(action.amount));
    store.dispatchSync(new ClassIncrement(4));
    store.mocks.clear();
    expect(store.mocks.get(ClassIncrement)).toBeUndefined();
    class Parent extends KissAction<State> {
      reduce() { this.dispatchSync(Add(3)); return null; }
    }
    store.dispatchSync(new Parent());
    expect(store.state.count).toBe(16);
  });

Bdd(feature)
  .scenario('Equal factory names have independent failures, and independent stores share no execution data.')
  .given('Two different factories with the same function name and one helper shared by two stores.')
  .when('One action fails with a keyed user exception and its error is cleared.')
  .then('Only the dispatched factory in its own store has a failure and its name remains readable.')
  .run(async () => {
    const make = () => { const Fail = (key: string) => createAction({ type: Fail,
      get statusKey(): string { return key; },
      reduce(): null { throw new UserException('failed'); },
    }); return Fail; };
    const A = make(), B = make(), first = newStore(), second = newStore();
    const a = A('x'), b = B('x');
    expect(a.constructor.name).toBe('Fail');
    expect(a.constructor).not.toBe(b.constructor);
    await first.dispatchAndWait(a);
    expect(first.isFailed(A)).toBe(true);
    expect(first.exceptionFor(A, { statusKey: 'x' })?.message).toBe('failed');
    expect(first.isFailed(B)).toBe(false);
    expect(second.isFailed(A)).toBe(false);
    first.clearExceptionFor([A, ClassIncrement], { statusKey: 'x' });
    expect(first.isFailed(A)).toBe(false);
  });

Bdd(feature)
  .scenario('Invalid definitions fail without evaluating accessors, while undefined optional callbacks keep defaults.')
  .given('JavaScript definitions with invalid required values, reserved fields, or callback accessors.')
  .when('The configured creator constructs the definitions.')
  .then('Invalid definitions throw StoreException and an omitted polling callback still receives the existing validation.')
  .run(async () => {
    const fromJavaScript = (definition: unknown) => Reflect.apply(createAction, undefined, [definition]);
    let reads = 0;
    for (const definition of [null, {}, { type: Increment }, { type: ClassIncrement, reduce() { return null; } },
      { type: Increment, reduce: 1 }, { get type() { reads++; return Increment; }, reduce() { return null; } },
      { type: Increment, get reduce() { reads++; return () => null; } },
      ...['constructor', 'dispatch', 'state', 'status', '_store'].map(key => ({ type: Increment, reduce() { return null; }, [key]: 1 })),
      { type: Increment, reduce() { return null; }, get before() { reads++; return () => {}; } },
    ]) expect(() => fromJavaScript(definition)).toThrow(StoreException);
    expect(reads).toBe(0);
    const Empty = () => createAction({ type: Empty, reduce(): null { return null; }, before: undefined, after: undefined, retry: undefined });
    const store = newStore(); store.dispatchSync(Empty());
    expect(store.state.count).toBe(0);
    const MissingPoll = () => createAction({ type: MissingPoll, poll: Poll.start, pollInterval: 100,
      createPollingAction: undefined, async reduce(): Promise<null> { return null; },
    });
    expect(() => store.dispatch(MissingPoll())).toThrow(/createPollingAction/);
  });

Bdd(feature)
  .scenario('Function actions retain lifecycle order, swallowed errors, and self-wait protection.')
  .given('An action with async before, a reducer, an error wrapper, and after.')
  .when('The reducer waits for its own factory and the wrapper swallows that error.')
  .then('The existing self-wait error is produced and after runs with the action receiver.')
  .run(async () => {
    const trace: string[] = [];
    const Self = () => createAction({ type: Self,
      async before() { await Promise.resolve(); trace.push('before'); },
      async reduce(): Promise<null> {
        trace.push('reduce');
        await this.waitAllActionTypes([Self]);
        await this.waitActionType(Self);
        return null;
      },
      wrapError(error) { trace.push(String(error)); return null; },
      after() { trace.push('after'); this.setProp('finished', true); },
    });
    const store = newStore(), action = Self();
    await store.dispatchAndWait(action);
    expect(trace[0]).toBe('before'); expect(trace[1]).toBe('reduce');
    expect(trace[2]).toContain('cannot wait for its own type');
    expect(trace[3]).toBe('after');
    expect(store.isFailed(Self)).toBe(false);
    expect(store.prop('finished')).toBe(true);
    expect(() => store.dispatchSync(Self())).toThrow(StoreException);
  });
