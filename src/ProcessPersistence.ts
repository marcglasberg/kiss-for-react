import { PersistAction, Persistor } from "./Persistor";
import { KissAction, UpdateStateAction } from "./KissAction";
import { Store } from "./Store";
import { StoreException } from "./StoreException";
import { capTimeoutMillis } from "./utils";

export class ProcessPersistence<St> {
  persistor: Persistor<St>;
  lastPersistedState: St | null;
  newestState: St | null;
  isPersisting = false;
  isANewStateAvailable = false;
  lastPersistTime: Date = new Date();
  timer?: ReturnType<typeof setTimeout>; // Timer's type
  isPaused = false;
  isInit = false;
  // False while `readInitialState` is running. State changes are only persisted after it finishes.
  isReady = false;
  // True only while the store applies the state read from the persistor. That's the only
  // dispatch allowed before the store is ready.
  isApplyingReadState = false;
  // Called by `readInitialState` right after `isReady` becomes true. The store uses it to
  // publish the readiness to the `useIsStoreReady` hook.
  onReady: (() => void) | null = null;
  private readonly _ready: Promise<void>;
  private _resolveReady!: () => void;
  // Called when the persistence process currently running finishes. See `_waitForPersisting`.
  private _persistingWaiters: ((attemptedState: St | null) => void)[] = [];
  // True if a `PersistAction` was dispatched while a persistence operation was running.
  // When it finishes, the state is persisted ignoring the throttle.
  private _isPersistActionWaiting = false;
  private _closed = false;
  // An explicit deletion also makes newestState differ from lastPersistedState.
  // Only save on persist() or shutdown if the app actually has a pending change.
  private _pendingSave = false;
  private _resetting = false;
  private _pauseAfterReset = false;
  private _resetWaiters: ((saved: boolean) => void)[] = [];

  /**
   * Called with the persistence errors: the errors thrown by `Persistor.persistDifference`
   * (after `Persistor.wrapError`, and only if it didn't return `null`), the errors thrown
   * while reading the persisted state, and the errors added with `Persistor.addError`.
   * The `originalError` is the error before `Persistor.wrapError` (or the same error, if it
   * didn't go through `wrapError`). If not set, the errors are logged with `Store.log()`.
   * The `observeOnly` is true when the error is also thrown to the caller (by `reset`), so it
   * should only be observed (given to the `errorObserver`), and not thrown again.
   */
  onError: ((error: any, originalError: any, observeOnly: boolean) => void) | null = null;

  constructor(persistor: Persistor<St>, lastPersistedState: St | null) {
    this.persistor = persistor;
    this.lastPersistedState = lastPersistedState;
    this.newestState = null;
    this._ready = new Promise<void>(resolve => this._resolveReady = resolve);
  }

  /**
   * Resolves when the persisted state has been read (or failed to read) at startup.
   * Never rejects.
   */
  ready(): Promise<void> {
    return this._ready;
  }

  async readInitialState(store: Store<St>, initialState: St) {
    try {
      await this._readInitialState(store, initialState);
    }
      //
    finally {
      // Now persist the state changes that happened while reading/saving the initial state.
      this.processAddedErrors();
      this.isReady = true;
      // Tells the store right away, so that it publishes the readiness to `useIsStoreReady`.
      // This runs after the read state was applied to the store (if there was one), so a
      // component that sees the store as ready also sees the restored state.
      this.onReady?.();
      this._resolveReady();
      // Applying a recovered state is not a pending change. If saving it failed,
      // wait for the next change instead of immediately retrying the same write.
      if (this._pendingSave) this.process(null, this.newestState as St);
    }
  }

  private async _readInitialState(store: Store<St>, initialState: St) {

    let stateReadFromPersistor: St | null;
    let needsSave: boolean;

    try {
      stateReadFromPersistor = await this.persistor.readState();
      needsSave = stateReadFromPersistor === null;
    } catch (error) {
      if (this._closed) return;
      stateReadFromPersistor = await this._recoverState(error);
      needsSave = true;
    }

    if (this._closed) return;
    let saved = true;
    if (needsSave) {
      const stateToSave = stateReadFromPersistor ?? initialState;
      try {
        await this._runAlone(() => this.persistor.saveInitialState(stateToSave));
      } catch (error) {
        saved = false;
        this.lastPersistedState = null;
        const kind = stateReadFromPersistor === null ? 'initial' : 'recovered';
        this.log('Error saving ' + kind + ' state:' + error + '.');
        this.reportError(error);
      }
    }
    if (this._closed) return;
    if (stateReadFromPersistor !== null) {
      // Apply the read or recovered state even if saving the recovered state failed.
      // In this case, the initial-state passed in the Store constructor was used
      // only while the persisted state is loading.
      // The slices of server state merged while the persisted state was being read (see
      // `Store.mergeServerState`) are merged into it again, so that they are not lost.
      const stateToApply = store._applyPendingServerSlices(stateReadFromPersistor);
      let promise: Promise<unknown>;
      this.isApplyingReadState = true;
      try {
        promise = store.dispatchAndWait(
          new UpdateStateAction<St>(
            (_) => stateToApply,
            false, // Do not persist the state we just read from the persistence.
          )
        );
      } finally {
        this.isApplyingReadState = false;
      }
      await promise;

      // After a failed recovery write the next change must save the whole state.
      this.lastPersistedState = saved ? stateReadFromPersistor : null;
    }
  }

  private async _recoverState(readError: any): Promise<St | null> {
    this.log('Error reading state:' + readError + '. Trying to recover.');
    if (this._closed) return null;
    try {
      // A JavaScript persistor from an older version may not have this method.
      const state = await this.persistor.recoverState?.(readError);
      if (state != null) return state;
    } catch (error) {
      if (this._closed) return null;
      this.log('Error recovering state:' + error + '.');
      if (error !== readError) this.reportError(error);
    }

    if (this._closed) return null;
    this.reportError(readError);
    if (this._closed) return null;
    try {
      await this._runAlone(() => this.persistor.deleteState());
    } catch (error) {
      this.log('Error deleting the state:' + error + '.');
      this.reportError(error);
    }
    return null;
  }

  private log(message: string) {
    try {
      Store.log(message);
    } catch {
      // Discard error.
    }
  }

  /**
   * Gives the error to `onError`, or logs it if `onError` is not set.
   */
  private reportError(error: any, originalError: any = error, observeOnly: boolean = false) {
    if (this.onError) {
      try {
        this.onError(error, originalError, observeOnly);
      } catch (_error) {
        this.log('Error processing a persistence error:' + _error + '.');
      }
    }
    //
    else this.log('Persistence error:' + error + '.');
  }

  /**
   * Reports the errors added with `Persistor.addError`, removing them from the persistor.
   */
  processAddedErrors(): void {
    while (true) {
      let error: any;
      try {
        error = this.persistor.getAndRemoveFirstError?.();
      } catch {
        return;
      }
      if (error === null || error === undefined) break;
      this.reportError(error);
    }
  }

  get throttle(): number {
    return this.persistor.throttle || 0;
  }

  /**
   * Same as `Persistor.saveInitialState` but will remember the `initialState` as the
   * `lastPersistedState`. If a save is running, waits for it to finish first, so that it can't
   * overwrite the `initialState` later.
   */
  async saveInitialState(initialState: St): Promise<void> {
    return this._runAlone(async () => {
      this._pendingSave = false;
      this.lastPersistedState = initialState;
      try {
        await this.persistor.saveInitialState(initialState);
      } catch (error) {
        // Not saved, so it's not considered persisted (unless it was replaced in the meantime).
        if (this.lastPersistedState === initialState) this.lastPersistedState = null;
        throw error;
      }
    });
  }

  /**
   * Same as `Persistor.readState` but will remember the read state as the `lastPersistedState`.
   * If a save is running, waits for it to finish first, so that it reads the saved state, and
   * so that the save can't change the `lastPersistedState` later.
   */
  async readState(): Promise<St | null> {
    return this._runAlone(async () => {
      const state = await this.persistor.readState();
      this.lastPersistedState = state;
      return state;
    });
  }

  /**
   * Same as `Persistor.deleteState` but will clear the `lastPersistedState`.
   * If a save is running, waits for it to finish first, so that it can't put the deleted
   * state back later.
   */
  async deleteState(): Promise<void> {
    return this._runAlone(async () => {
      this._cancelTimer();
      this._pendingSave = false;
      this.lastPersistedState = null;
      await this.persistor.deleteState();
    });
  }

  /**
   * Runs the `operation` when no other persistence operation is running, so that they don't
   * overlap. While it runs, state changes are not saved. They are saved when it finishes, if
   * necessary.
   */
  private async _runAlone<T>(operation: () => Promise<T>): Promise<T> {
    while (this.isPersisting) await this._waitForPersisting();
    if (this._closed) throw new StoreException('The store was shut down.');
    this._startOperation();
    try {
      return await operation();
    } finally {
      this._finishOperation();
    }
  }

  private _startOperation(): void {
    this.isPersisting = true;
  }

  /**
   * Called when a persistence operation finishes (even if it failed). If the state may have
   * changed while it was running, persists it if necessary.
   */
  private _finishOperation(attemptedState: St | null = null): void {
    this.processAddedErrors();
    this.isPersisting = false;
    const waiters = this._persistingWaiters;
    this._persistingWaiters = [];
    for (const resolve of waiters) resolve(attemptedState);

    const newStateAvailable = this.isANewStateAvailable;
    const persistActionWaiting = this._isPersistActionWaiting;
    this.isANewStateAvailable = false;
    this._isPersistActionWaiting = false;

    // If a new state became available while the operation was running, save it if necessary.
    // If a PersistAction was dispatched meanwhile, the throttle is ignored.
    if (newStateAvailable)
      this._process(null, this.newestState as St, persistActionWaiting);
  }

  /** @internal */
  _startReset(): void {
    // Resetting while the persisted state is still being read is a developer error:
    // the read would finish afterwards and bring back the old user's state.
    if (!this.isReady)
      throw new StoreException(
        'Called reset() while the persisted state is still being read. ' +
        'Wait for store.ready() before calling reset().');

    if (this._resetting) throw new StoreException('A reset() is already in progress.');
    this._resetting = true;
    this._pauseAfterReset = false;
    this.isPaused = true;
    this._cancelTimer();
  }

  /** @internal */
  async _deleteResetState(): Promise<void> {
    // deleteState serializes the deletion with an in-flight save.
    try {
      await this.deleteState();
    } catch (error) {
      this.reportError(error, error, true);
      throw error;
    }
  }

  /** @internal */
  async _persistResetState(initialState: St): Promise<void> {
    // The state can be identical to the old one. There may have been no
    // state change notification, but we just deleted the persisted copy.
    this.newestState = initialState;
    this.lastPersistTime = new Date();
    try {
      await this.saveInitialState(initialState);
    } catch (error) {
      // If the initial save fails, the store must not dispatch resetAction.
      let processed: unknown;
      try {
        processed = this.persistor.wrapError?.(error) ?? error;
      } catch (wrapped) {
        processed = wrapped;
      }
      this.reportError(processed, error, true);
      throw processed;
    }
  }

  /** @internal */
  _endReset(saved: boolean): void {
    this._resetting = false;
    this.isPaused = this._closed || !saved || this._pauseAfterReset;
    for (const resolve of this._resetWaiters) resolve(saved);
    this._resetWaiters = [];
  }

  /**
   * 1) If we're still persisting the last time, don't persist no matter what.
   *    Instead, check again when it finishes.
   * 2) If action is of type `UpdateStateAction` with `ifPersists` false,
   *    don't persist, but consider the state as persisted (if no earlier change is waiting to
   *    be saved). This is done even while the persistor is paused.
   * 3) If throttle period is done (or if action is PersistAction), persist.
   * 4) If throttle period is NOT done, create a timer to persist as soon as it finishes.
   *
   * Return true if the persist process started.
   * Return false if persistence was postponed.
   *
   */
  process(action: KissAction<St> | null, newState: St): boolean {
    return this._process(action, newState, false);
  }

  /**
   * Same as `process`, but if `ignoreThrottle` is true, the throttle is ignored,
   * as if the action were a `PersistAction`.
   */
  private _process(action: KissAction<St> | null, newState: St, ignoreThrottle: boolean): boolean {
    if (this._closed) return false;
    // True if an earlier state change was not saved yet. For example, because it's waiting for
    // the throttle, for a running save to finish, or for the paused persistor to resume.
    const hasUnsavedChange = this.isInit && (this.newestState !== this.lastPersistedState);

    this.isInit = true;
    this.newestState = newState;

    const isNotPersisted = (action instanceof UpdateStateAction) && (!action.ifPersists);

    // 1) While a persistence operation is running, remember to check again when it finishes.
    // This is done even if the new state is the last persisted state, since the running
    // operation will change the last persisted state when it finishes. But not for a state
    // that should not be persisted.
    if (this.isPersisting && !isNotPersisted) {
      this.isANewStateAvailable = true;
      if ((action instanceof PersistAction || ignoreThrottle) && !this.isPaused)
        this._isPersistActionWaiting = true;
    }

    if (this.lastPersistedState === newState) return false;

    // This is checked even while the persistor is paused. Otherwise, when it resumes,
    // it would see a difference, and save the state that should not be persisted.
    if (isNotPersisted) {
      // Only consider this state as persisted if no earlier change is waiting to be saved.
      // Otherwise, those earlier changes would be lost. In that case, the pending save will
      // save the newest state, which includes this one.
      if (!hasUnsavedChange && !this.timer && !this.isPersisting && !this.isANewStateAvailable)
        this.lastPersistedState = this.newestState;
      return false;
    }

    this._pendingSave = true;
    if (this.isPaused) return false;

    // While the initial state is being read/saved, don't persist. It will be persisted when it finishes.
    if (!this.isReady) return false;

    // 1) If we're still persisting the last time, don't persist no matter what.
    // It was already remembered above, to check again when it finishes.
    if (this.isPersisting) {
      return false;
    }
    //
    else {

      const now = new Date();

      // 2) If throttle period is done (or if action is PersistAction), persist.
      if (
        now.valueOf() - this.lastPersistTime.valueOf() >= this.throttle
        || (action instanceof PersistAction)
        || ignoreThrottle
      ) {
        this._cancelTimer();
        this._persist(now, newState).then();
        return true;
      }

      // 3) If throttle period is NOT done, create a timer to persist as soon as it finishes.
      else {
        if (!this.timer) {

          const asSoonAsThrottleFinishes = this.throttle - (now.valueOf() - this.lastPersistTime.valueOf());

          this.timer = setTimeout(() => {
            this.timer = undefined;
            this.process(null, this.newestState as St); // TypeScript forced cast
          }, capTimeoutMillis(asSoonAsThrottleFinishes));
        }
        return false;
      }
    }
  }

  private _cancelTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  /**
   * Resolves with the state the current save attempted, even on failure.
   * Other operations (such as manual deletion) resolve with null.
   * Only call it while `isPersisting` is true.
   *
   * Note we use the `isPersisting` flag, and don't keep the promise of the running process.
   * When `persistDifference` throws synchronously, instead of returning a rejected promise,
   * `_persist` finishes before it even returns its promise. A kept promise would then never be
   * cleared, and waiting for it in a loop would freeze the app.
   */
  private _waitForPersisting(): Promise<St | null> {
    return new Promise(resolve => this._persistingWaiters.push(resolve));
  }

  // Never rejects. A `persistDifference` that throws synchronously, or returns a rejected
  // promise, is handled the same way: its error is reported, and the state is not saved.
  private async _persist(now: Date, newState: St): Promise<void> {
    this._startOperation();
    this.lastPersistTime = now;
    this.isANewStateAvailable = false;

    try {
      await this.persistor.persistDifference(
        this.lastPersistedState,
        newState
      );

      // Only consider the state persisted if it succeeded. Otherwise, the next time we persist,
      // the difference will be calculated from the last state that was actually persisted.
      this.lastPersistedState = newState;
      this._pendingSave = this.newestState !== newState;
    }
      //
    catch (error) {
      // The error is reported, never thrown, so it can't become an unhandled rejection.
      // Note the save is not retried here. It will be tried again when the state changes.
      let processedError: any;
      try {
        processedError = this.persistor.wrapError ? this.persistor.wrapError(error) : error;
      } catch (_error) {
        // If `wrapError` throws, the thrown error is used instead.
        processedError = _error;
      }
      if (processedError !== null && processedError !== undefined)
        this.reportError(processedError, error, this._resetting);
    }
      //
    finally {
      // If a new state became available while the present state was saving, save again.
      this._finishOperation(newState);
    }
  }

  /** Save pending changes without pausing, bypassing the throttle. */
  async persist(): Promise<void> {
    if (this._closed || this.isPaused) return;
    // Start the write synchronously when the store is ready and idle.
    if (!this.isReady) await this._ready;
    let nextState: St | null = null;
    while (this.isPersisting) {
      const attempted = await this._waitForPersisting();
      // Concurrent callers share the same attempt, including its error handling.
      if (attempted !== null && (attempted === this.newestState || attempted === nextState)) return;
      // A new write may have started as soon as the previous one finished.
      // Wait for this state without chasing subsequent changes indefinitely.
      nextState = this.newestState;
    }
    if (this._closed || this.isPaused || !this._pendingSave ||
        this.lastPersistedState === this.newestState) return;

    this._cancelTimer();
    await this._persist(new Date(), this.newestState as St);
  }

  /**
   * Pause the `Persistor` temporarily.
   *
   * When `pause` is called, the Persistor will not start a new persistence process, until method
   * `resume` is called. This will not affect the current persistence process, if one is currently
   * running.
   *
   * Note: A persistence process starts when the `persistDifference` method is called, and
   * finishes when the promise returned by that method completes.
   *
   */
  pause(): void {
    if (this._resetting) this._pauseAfterReset = true;
    this.isPaused = true;
  }

  /** Stop automatic saves and cancel the throttle timer. */
  dispose(): void {
    this._closed = true;
    this.pause();
    this._cancelTimer();
  }

  /** @internal Stop scheduling writes immediately, then finish saving before cleanup. */
  async _shutdown(persist: boolean): Promise<void> {
    // A reset pauses persistence, including after failure. Never write the old session back.
    const save = persist && this.isReady && !this.isPaused;
    this.dispose();
    if (this.isPersisting) await this._waitForPersisting();
    if (save && this._pendingSave && this.lastPersistedState !== this.newestState)
      await this._persist(new Date(), this.newestState as St);
  }

  /**
   * Persists the current state (if it's not yet persisted), then pauses the `Persistor`
   * temporarily.
   *
   *
   * When `persistAndPause` is called while the persisted state is still being read, while a
   * `reset` is running, or while a persistence process is running, it waits for them to
   * finish. Note reset persists its initial-state, and the state before it is never persisted. Then, if the current state is
   * not yet persisted, it immediately starts a new persistence process (ignoring `throttle`).
   * The returned promise completes when the current state is persisted.
   *
   * If the save fails, Kiss reports the error (see `onError`) and the promise still resolves.
   *
   * Then, the Persistor will not start another persistence process, until method `resume` is
   * called.
   *
   * Note: A persistence process starts when the `persistDifference` method is called, and
   * finishes when the promise returned by that method completes.
   *
   */
  async persistAndPause(): Promise<void> {
    if (this._closed) return;
    this.pause();

    this._cancelTimer();

    // If the persisted state is still being read, wait until it finishes.
    await this._ready;

    // Never flush the previous user's state during or after a failed reset.
    while (this._resetting || this.isPersisting) {
      if (this._resetting) {
        const saved = await new Promise<boolean>(resolve => this._resetWaiters.push(resolve));
        if (!saved) return;
      } else await this._waitForPersisting();
    }

    if (!this._closed && this.isInit && (this.lastPersistedState !== this.newestState)) {
      const now = new Date();
      await this._persist(now, this.newestState as St); // TypeScript forced cast
    }
  }

  /**
   * Resumes persistence by the `Persistor`, after calling `pause` or `persistAndPause`.
   */
  resume(): void {
    if (this._closed) return;
    if (this._resetting) {
      this._pauseAfterReset = false;
      return;
    }
    this.isPaused = false;
    if (this.isInit) this.process(null, this.newestState as St);
  }
}

