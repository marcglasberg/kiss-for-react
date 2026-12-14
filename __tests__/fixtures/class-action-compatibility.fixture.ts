// Existing class syntax: no configureActions, createAction, or new return annotations.
import {createStore, KissAction, LoadPages, OptimisticCommand, OptimisticSync, OptimisticSyncWithPush,
  PagedList, ServerPush, Store, UserException, useIsWaiting, useIsFailed, useExceptionFor,
  useClearExceptionFor, useSuspense, useStore} from '../../src';

export type State = {count: number};
export abstract class AppAction extends KissAction<State> {
  get count() {return this.state.count;}
  add(amount: number) {return {count: this.count + amount};}
}

export class Increment extends AppAction {
  constructor(readonly userId: string, public amount = 1, ...tags: string[]) {super(); this.tags = tags;}
  readonly tags: string[];
  get doubled() {return this.amount * 2;}
  set doubled(value) {this.amount = value / 2;}
  get scopeKey() {return this.userId;}
  reduce() {return this.add(this.doubled);}
  before() {this.setProp('lastUser', this.userId);}
  after() {this.log('finished', this.userId);}
  abortReduce(state: State) {return state.count < 0;}
  shouldRetry(error: unknown, attempt: number) {return error instanceof Error && attempt < 3;}
  createPollingAction() {return new Increment(this.userId, this.amount);}
  wrapError(error: unknown) {return new UserException(String(error));}
  methods() {
    this.isWaiting(AppAction); this.isFailed(Increment); this.exceptionFor(Increment);
    this.clearExceptionFor(Increment); this.clearAllExceptions();
    this.dispatch(new Increment(this.userId)); this.dispatchSync(new Increment(this.userId));
    this.dispatchAndWait(new Increment(this.userId)); this.dispatchAll([new Increment(this.userId)]);
    this.dispatchAndWaitAll([new Increment(this.userId)]);
    this.waitActionType(Increment); this.waitAllActionTypes([Increment]);
    const ownWait = this.waitAnyActionTypeFinishes([Increment]);
    const ownNullableWait = this.waitAnyActionTypeFinishes([Increment], {onTimeout() {}});
    return {ownWait, ownNullableWait};
  }
}

export class Load extends AppAction {
  constructor(readonly userId: string) {super();}
  async reduce() {await Promise.resolve(); return (state: State) => ({count: state.count + 1});}
}

export const store = new Store<State>({initialState:{count:0}});
const increment = new Increment('Ada', 2, 'tag');
export const doubled = increment.doubled;
export const classes = [Increment, Load];
export const readonlyClasses = [Increment, Load] as const;
const BoundLoad = Load.bind(null, 'Ada');
store.dispatch(increment); store.dispatchSync(new Increment('Ada'));
store.dispatchAndWait(new Load('Ada')); store.dispatchAll([new Increment('Ada'), new Load('Ada')]);
store.dispatchAndWaitAll([new Increment('Ada')]);
store.dispatchWhen(new Increment('Ada'), state => state.count > 0, {timeoutMillis:1000});
store.abort(AppAction); store.abort([Increment, Load]); store.abort(BoundLoad);
store.isWaiting(AppAction); store.isWaiting(classes); store.isWaiting(readonlyClasses);
store.isFailed(classes); store.exceptionFor(classes); store.clearExceptionFor(classes);
store.waitActionType(Load); store.waitAllActionTypes(classes);
export const wait = store.waitAnyActionTypeFinishes(classes);
export const nullableWait = store.waitAnyActionTypeFinishes(classes, {onTimeout() {}});
store.mocks.add(Increment, original => new Increment(original.userId, original.amount + 1));
store.mocks.add(Load, originalLoad => new Load(originalLoad.userId));
export const mock = store.mocks.get(Increment);
store.mocks.remove(Increment); store.mocks.clear();

export function View() {
  useIsWaiting(AppAction); useIsWaiting(classes); useIsFailed(Increment);
  useExceptionFor(Load); useClearExceptionFor()(classes); useSuspense(AppAction);
  const {dispatch, abort, waitActionType, waitAllActionTypes, waitAnyActionTypeFinishes} = useStore();
  dispatch(new Increment('Ada')); abort(Load); waitActionType(Load); waitAllActionTypes(classes);
  waitAnyActionTypeFinishes(classes);
  return null;
}

// Existing constructor-shaped annotations also remain valid.
type Constructor<A> = new (...args: any[]) => A;
export function installMock<A extends KissAction<State>>(type: Constructor<A>, replacement: (action: A) => A) {
  store.mocks.add(type, replacement);
}
installMock(Increment, originalGeneric => new Increment(originalGeneric.userId, originalGeneric.amount));
const base: KissAction<State> = increment;
export const status = base.status.isCompleted;

// @ts-expect-error Class constructor parameters must keep their original types.
new Increment(1);
// @ts-expect-error Class getters still infer the setter parameter type.
increment.doubled = 'wrong';
// @ts-expect-error Typed class mock instances cannot acquire unknown fields.
store.mocks.add(Increment, original => new Increment(original.missing));
// @ts-expect-error The base instance still protects its lifecycle methods.
base.reduce();
// @ts-expect-error A timeout callback still makes the wait result nullable.
const nonNullable: Promise<KissAction<State>> = nullableWait;

// The state alone remains enough. Supplying more types makes their values required.
type Services = {load: () => number};
type Env = 'test' | 'production';
type Config = {debug: boolean};
const initialState = {count: 0};
const typed = createStore<State, Services, Env, Config>({
  initialState,
  env: 'test',
  config: store => ({debug: store.env === 'test'}),
  deps: store => ({load: () => store.config.debug ? 1 : 0}),
});
const partial: Store<State, Services> = typed;
const simple: Store<State> = partial;
const count: number = typed.deps.load();
// @ts-expect-error Omitted generic arguments default to unknown.
simple.deps.load();
// @ts-expect-error Typed dependencies require a factory.
createStore<State, Services>({initialState});
// @ts-expect-error A factory must supply the promised service.
createStore<State, Services>({initialState, deps: () => ({load: () => 'wrong'})});
// @ts-expect-error A store with a typed environment must receive it.
new Store<State, unknown, Env>({initialState});
// @ts-expect-error The configuration factory cannot be omitted when Config is required.
createStore<State, unknown, unknown, Config>({initialState});
// @ts-expect-error The configuration factory cannot use services before they exist.
createStore<State, Services, unknown, Config>({initialState, config: s => ({debug: s.deps.load() > 0}), deps: () => typed.deps});

// Specialized actions keep their original arguments before the optional store types.
type StoreTypes<A> = A extends KissAction<State, infer D, infer E, infer C> ? [D, E, C] : never;
type TypedActions = [
  LoadPages<State, string[], number, Services, Env, Config>,
  OptimisticCommand<State, boolean, Services, Env, Config>,
  OptimisticSync<State, boolean, Services, Env, Config>,
  OptimisticSyncWithPush<State, boolean, Services, Env, Config>,
  ServerPush<State, Services, Env, Config>,
];
type ExistingActions = [
  LoadPages<State, string[], number>,
  OptimisticCommand<State, boolean>,
  OptimisticSync<State, boolean>,
  OptimisticSyncWithPush<State, boolean>,
  ServerPush<State>,
];
type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false;
type CheckStoreTypes<Actions extends KissAction<State>[], Expected> = {
  [I in keyof Actions]: Equal<StoreTypes<Actions[I]>, Expected>;
};
export const typedActions: CheckStoreTypes<TypedActions, [Services, Env, Config]> = [true, true, true, true, true];
export const existingActions: CheckStoreTypes<ExistingActions, [unknown, unknown, unknown]> = [true, true, true, true, true];

type Cards = {cards: PagedList<string[], number>};
type CardServices = {loadCards(options: {page: number}): Promise<string[]>};
class FetchCardPages extends LoadPages<Cards, string[], number, CardServices> {
  getPagesFromState(state: Cards) {return state.cards;}
  applyPagesToState(state: Cards, cards: PagedList<string[], number>) {return {...state, cards};}
  initialPageParam() {return 1;}
  nextPageParam() {return null;}
  loadPage(page: number) {
    // @ts-expect-error The service requires a numeric page.
    this.deps.loadCards({page: '1'});
    // @ts-expect-error The omitted configuration type stays unknown.
    void this.config.debug;
    return this.deps.loadCards({page});
  }
}
declare const cardStore: Store<Cards, CardServices>;
cardStore.dispatch(new FetchCardPages('next'));
