import { KissAction } from './KissAction';
import { Store } from './Store';
import { describeValue } from './utils';

/**
 * Use it like this:
 *
 * ```ts
 * const store = createStore<State>({
 *   initialState: State.initialState(),
 *   persistor: new MyPersistor(),
 * });
 *
 * await store.ready();
 * store.dispatch(new InitAppAction());
 * ```
 *
 * Do NOT read the state yourself before creating the store. When the store is created,
 * Kiss calls `readState` once. If there is a saved state, it replaces the initial state in the
 * store. If there is none, Kiss calls `saveInitialState` with the initial state.
 * If reading throws, Kiss calls `recoverState` before it considers deleting the saved state.
 *
 * Until the persisted state is loaded, the store state is the `initialState`, which your UI can
 * use while loading. Changes made to the state before `store.ready()` resolves may be
 * overwritten by the persisted state, so wait for it before dispatching the actions that
 * start your app.
 */
export abstract class Persistor<St> {

  /**
   * Function `readState` should read/load the saved state from the persistence.
   * It will be called only once per run, when the app starts, during the store creation.
   *
   * - If the state is not yet saved (first app run), `readState` should return `null`.
   *
   * - If the saved state is valid, `readState` should return the saved state.
   *
   * - If the saved state is corrupted but can be fixed, `readState` should save the fixed
   *   state and then return it.
   *
   * You can handle errors here with try/catch. If `readState` throws at startup,
   * Kiss calls `recoverState(error)`. Returning `null` skips recovery.
   *
   * If you prefer to fix the problem yourself, but still let the user know about it, you
   * can report an error with `addError` instead of throwing. For example:
   *
   * ```ts
   * async readState(): Promise<State | null> {
   *   try {
   *     return await this.read();
   *   } catch (error) {
   *     await this.deleteState();
   *     this.addError(new UserException('Could not read your data, so it was reset.'));
   *     return null;
   *   }
   * }
   * ```
   */
  abstract readState(): Promise<St | null>;

  /**
   * Called once if `readState` throws at startup. The argument is the original error.
   * Override this method to repair the data or load a backup. Return the recovered
   * state and Kiss will save it with `saveInitialState` before the store becomes ready.
   * If saving fails, the store still uses the recovered state and reports the save error.
   *
   * After a successful recovery, Kiss doesn't send the read error to the errorObserver.
   * To let the user know, call `this.addError(new UserException('Restored your backup.'))`.
   *
   * If you return `null` (the default) or throw, Kiss reports the read error and any
   * recovery error, then tries to delete the saved state and save the initial state.
   */
  async recoverState(_error: any): Promise<St | null> {
    return null;
  }

  /**
   * Function `deleteState` should delete/remove the saved state from the persistence.
   */
  abstract deleteState(): Promise<void>;

  /**
   * Function `persistDifference` should save the new state to the persistence,
   * and return a `Promise` that completes only after it is persisted.
   *
   * This new state is provided to the function as a parameter called `newState`.
   * For simpler apps where your state is small, you can simply persist the whole `newState`
   * every time.
   *
   * But for larger apps, you may compare it with the last persisted state, and persist only
   * the difference between them. The last persisted state is provided to the function as a
   * parameter called `lastPersistedState`. It may be `null` if there is no persisted state
   * yet (first app run).
   *
   * If this method throws an error, it will first be processed by `wrapError`, and then
   * given to the store's `errorObserver` (with a `null` action). If the resulting error is
   * a `UserException`, it is shown to the user. If it's another error, it's thrown as an
   * unhandled promise rejection. If it's `null`, it's swallowed. Also, `newState` will NOT be considered persisted,
   * so the next call will receive the same `lastPersistedState`. Note the save is not retried
   * by itself: it will be tried again the next time the state changes. Throwing synchronously,
   * instead of returning a rejected `Promise`, is handled the same way.
   *
   * @param lastPersistedState The last state that was persisted. It may be null.
   * @param newState The new state to be persisted.
   */
  abstract persistDifference(
    lastPersistedState: St | null,
    newState: St
  ): Promise<void>;

  /**
   * Function `saveInitialState` should save the given `state` to the persistence,
   * replacing any previous state that was saved.
   *
   * The default implementation calls `persistDifference` with a `null` last persisted state.
   *
   * If this method throws, nothing is considered persisted, so the next call to
   * `persistDifference` will receive a `null` last persisted state.
   */
  saveInitialState(state: St): Promise<void> {
    return this.persistDifference(null, state);
  }

  /**
   * The default throttle is 2 seconds (2000 milliseconds).
   * Return `null` to turn off the throttle.
   */
  get throttle(): number | null {
    return 2000; // Default throttle is 2 seconds.
  }

  /**
   * If any error is thrown by `persistDifference`, you have the chance to further process
   * it by using `wrapError`. Usually this is used to wrap the error inside another that
   * better describes the failure. For example, you could turn a storage error into a
   * `UserException`, so that it's shown to the user:
   *
   * ```ts
   * wrapError(error: any) {
   *   return (error instanceof StorageError)
   *     ? new UserException('Could not save your data.', { hardCause: error })
   *     : error;
   * }
   * ```
   *
   * To ignore the error, return `null`. Note the state that failed to save is still NOT
   * considered persisted.
   *
   * If instead of RETURNING an error you THROW an error inside `wrapError`, Kiss will use
   * the thrown error instead of the original error. But it's recommended that you return it.
   */
  wrapError(error: any): any {
    return error;
  }

  private readonly _errors: any[] = [];

  /**
   * Reports an error without throwing it. The error will be given to the store's
   * `errorObserver` (with a `null` action), and if it's a `UserException`, it will be shown
   * to the user. Other errors are thrown as unhandled promise rejections. Errors added here don't go through `wrapError`.
   *
   * This is useful in `readState`, `recoverState`, `deleteState` and `saveInitialState`, when you can fix
   * the problem yourself, but still want to let the user know about it.
   */
  addError(error: any): void {
    this._errors.push(error);
  }

  /**
   * Returns the first error added with `addError`, and removes it.
   * Returns `null` if there are no errors. Used by Kiss.
   */
  getAndRemoveFirstError(): any {
    return (this._errors.length === 0) ? null : this._errors.shift();
  }
}

/**
 * A decorator to print persistor information to the console.
 * Use it like this:
 *
 * ```ts
 * const store = createStore<State>({
 *   ...otherOptions,
 *   persistor: new PersistorPrinterDecorator<State>(persistor),
 * });
 * ```
 */
export class PersistorPrinterDecorator<St> extends Persistor<St> {
  private _persistor: Persistor<St>;

  constructor(persistor: Persistor<St>) {
    super();
    this._persistor = persistor;
  }

  async readState(): Promise<St | null> {
    Store.log('Persistor: read state.');
    return this._persistor.readState();
  }

  async recoverState(error: any): Promise<St | null> {
    Store.log('Persistor: recover state.');
    return this._persistor.recoverState?.(error) ?? null;
  }

  async deleteState(): Promise<void> {
    Store.log('Persistor: delete state.');
    return this._persistor.deleteState();
  }

  async persistDifference(
    lastPersistedState: St | null,
    newState: St
  ): Promise<void> {
    // The states are only described when logging is on. Describing them never throws.
    Store._logLazy(() => `Persistor: persist difference:
      lastPersistedState = ${describeValue(lastPersistedState)}
      newState = ${describeValue(newState)}`);
    return this._persistor.persistDifference(lastPersistedState, newState);
  }

  async saveInitialState(state: St): Promise<void> {
    Store.log('Persistor: save initial state.');
    return this._persistor.saveInitialState(state);
  }

  get throttle(): number | null {
    return this._persistor.throttle;
  }

  wrapError(error: any): any {
    return this._persistor.wrapError(error);
  }

  addError(error: any): void {
    this._persistor.addError(error);
  }

  getAndRemoveFirstError(): any {
    return this._persistor.getAndRemoveFirstError();
  }
}

/**
 * A dummy persistor.
 */
export class PersistorDummy<St> extends Persistor<St | null> {
  async readState(): Promise<St | null> {
    return null;
  }

  async deleteState(): Promise<void> {
    return;
  }

  async persistDifference(_lastPersistedState: St | null, _newState: St): Promise<void> {
    return;
  }

  async saveInitialState(_state: St | null): Promise<void> {
    return;
  }

  get throttle(): number | null {
    return null;
  }
}

export class PersistException extends Error {
  constructor(message: string) {
    super(message);

    this.name = 'PersistException';

    // Maintains proper stack trace for where our error was thrown (only available on V8).
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, PersistException);
    }
  }
}

/**
 * Prefer `store.persist()` to save pending changes immediately, ignoring the throttle.
 * Dispatch `PersistAction` when you want the request to go through the action system,
 * for example so your `actionObserver` can log it. It does not change the state.
 * Even `dispatchAndWait` waits only for the action. Use `await store.persist()`
 * to wait for the write itself.
 *
 * If the Persistor is currently persisting the state, the state is persisted as soon as it
 * finishes (still ignoring the throttle). It does nothing if the state is already persisted,
 * or if the Persistor is paused.
 */
export class PersistAction<St> extends KissAction<St> {
  reduce(): null {
    return null;
  }
}

