// Existing class syntax: no configureActions, createAction, or new return annotations.
import {KissAction, Store, UserException, useIsWaiting, useIsFailed, useExceptionFor,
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
  get statusKey() {return this.userId;}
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
