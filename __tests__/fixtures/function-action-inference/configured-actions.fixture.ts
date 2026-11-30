// Valid function actions used to check the public API and its emitted declarations.
import { configureActions, type AsyncReducer, type KissAction } from '../../../src';

export type State = { count: number };

// Application configuration. Actions can import this same createAction function.
export const createAction = configureActions<State>();

export const Increment = (userId: string, amount = 1) => createAction({
  type: Increment,
  userId,
  amount,
  values: [1, 2, 3],

  meuMetodo(multiplier = 1) {
    return this.state.count + this.amount * multiplier;
  },

  description() {
    return this.userId.toUpperCase() + ':' + this.meuMetodo();
  },

  get doubled(): number {
    return this.meuMetodo(2);
  },

  get quantity(): number {
    return this.amount;
  },

  set quantity(value) {
    this.amount = value;
  },

  get statusKey(): string {
    return this.userId;
  },

  async before() {
    await Promise.resolve();
    this.quantity += 1;
    this.description();
  },

  reduce(): State {
    const cached = this.prop<number>('cached');
    const mapped = this.values.map(value => this.meuMetodo(value));
    return {
      ...this.state,
      count: this.meuMetodo() + this.doubled + mapped.length + (cached ?? 0),
    };
  },

  abortReduce(state): boolean {
    return state.count < this.meuMetodo();
  },

  shouldRetry(error, attempt): boolean {
    return error instanceof Error && attempt < this.quantity;
  },

  wrapReduce(reduce): ReturnType<KissAction<State>['wrapReduce']> {
    this.description();
    return () => reduce();
  },

  wrapError(error) {
    this.description();
    return error === null ? null : new Error(String(error));
  },

  after() {
    this.setProp('description', this.description());
  },

  createPollingAction(): KissAction<State> {
    return Increment(this.userId, this.amount);
  },
});

export const Load = (userId: string, options?: { amount: number }) => createAction({
  type: Load,
  userId,
  amount: options?.amount ?? 1,
  meuMetodo() {
    return this.state.count + this.amount;
  },
  async reduce(): AsyncReducer<State> {
    await this.dispatchAndWait(Increment(this.userId));
    return state => ({ count: state.count + this.meuMetodo() });
  },
});

export const Sum = (...amounts: number[]) => createAction({
  type: Sum,
  amounts,
  total() {
    return this.amounts.reduce((sum, amount) => sum + amount, 0);
  },
  reduce(): State {
    return { count: this.state.count + this.total() };
  },
});

export const action: KissAction<State> = Increment('Ada');
export const completed = action.status.isCompleted;
