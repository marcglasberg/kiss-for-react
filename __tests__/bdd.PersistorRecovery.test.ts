import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { ClassPersistor, Persistor, PersistorPrinterDecorator, Store, UpdateStateAction, UserException } from '../src';

reporter(new FeatureFileReporter());

const feature = new Feature('Persistor recovery');
type State = { count: number };
const initial = { count: 0 };
const backup = { count: 42 };
const readError = new Error('Unreadable data');

class TestPersistor extends Persistor<State> {
  readState = jest.fn(async (): Promise<State | null> => { throw readError; });
  recoverState = jest.fn(async (_error: unknown): Promise<State | null> => backup);
  saveInitialState = jest.fn(async (_state: State) => {});
  deleteState = jest.fn(async () => {});
  persistDifference = jest.fn(async (_last: State | null, _next: State) => {});
  get throttle() { return null; }
}

function start(persistor: Persistor<State>) {
  const errors: unknown[] = [];
  const store = new Store<State>({
    initialState: initial, persistor, logger: null,
    errorObserver: ({ error }) => { errors.push(error); return null; },
  });
  return { store, errors };
}

Bdd(feature)
  .scenario('The store saves a recovered state before it becomes ready.')
  .given('Reading fails and the persistor can restore a backup.')
  .when('The store starts and the backup takes time to save.')
  .then('The store waits for the save, uses the backup and reports no read error.')
  .and('The next change is saved relative to the recovered state.')
  .run(async () => {
    const p = new TestPersistor();
    let finish!: () => void;
    const saving = new Promise<void>(resolve => { finish = resolve; });
    const started = new Promise<void>(resolve => {
      p.saveInitialState.mockImplementation(async () => { resolve(); await saving; });
    });
    const { store, errors } = start(new PersistorPrinterDecorator(p));
    let ready = false;
    const done = store.ready().then(() => { ready = true; });
    await started;
    expect(ready).toBe(false);
    finish();
    await done;
    expect(p.recoverState).toHaveBeenCalledTimes(1);
    expect(p.recoverState).toHaveBeenCalledWith(readError);
    expect(p.saveInitialState).toHaveBeenCalledTimes(1);
    expect(p.saveInitialState).toHaveBeenCalledWith(backup);
    expect(p.deleteState).not.toHaveBeenCalled();
    expect(store.state).toBe(backup);
    expect(errors).toEqual([]);
    const next = { count: 43 };
    store.dispatch(new UpdateStateAction<State>(() => next));
    expect(p.persistDifference).toHaveBeenCalledWith(backup, next);
  });

Bdd(feature)
  .scenario('A ClassPersistor can replace invalid JSON with a backup.')
  .given('The saved data cannot be deserialized.')
  .when('The app recovers a backup and then starts again.')
  .then('The next startup reads the repaired data without another recovery.')
  .run(async () => {
    let json = 'invalid JSON';
    class BackupPersistor extends ClassPersistor<State> {
      recoverState = jest.fn(async (_error: unknown) => backup);
    }
    const p = new BackupPersistor(async () => json, async text => { json = text; },
      async () => { json = ''; }, []);
    const first = start(p);
    await first.store.ready();
    expect(first.errors).toEqual([]);
    expect(p.recoverState).toHaveBeenCalledWith(expect.any(SyntaxError));
    await first.store.shutdown();
    const second = start(p);
    await second.store.ready();
    expect(second.store.state).toEqual(backup);
    expect(p.recoverState).toHaveBeenCalledTimes(1);
    expect(second.errors).toEqual([]);
  });

Bdd(feature)
  .scenario('A successful recovery can still notify the user.')
  .given('The persistor adds a UserException while restoring a backup.')
  .when('The store becomes ready.')
  .then('Only the notification is reported.')
  .run(async () => {
    const p = new TestPersistor();
    const notice = new UserException('Restored your backup.');
    p.recoverState.mockImplementation(async () => { p.addError(notice); return backup; });
    const { store, errors } = start(p);
    await store.ready();
    expect(errors).toEqual([notice]);
    expect(store.state).toBe(backup);
  });

Bdd(feature)
  .scenario('Recovery runs only when the initial read throws.')
  .given('The persistor returns a saved state or null.')
  .when('The store starts.')
  .then('Neither a successful read nor a first launch triggers recovery.')
  .run(async () => {
    for (const state of [backup, null]) {
      const p = new TestPersistor();
      p.readState.mockResolvedValue(state);
      const { store } = start(p);
      await store.ready();
      expect(p.recoverState).not.toHaveBeenCalled();
      expect(p.saveInitialState).toHaveBeenCalledTimes(state === null ? 1 : 0);
      expect(store.state).toBe(state ?? initial);
    }
  });

Bdd(feature)
  .scenario('The store falls back to its initial state when recovery fails.')
  .given('Reading fails and recovery <result>.')
  .when('The store starts.')
  .then('It reports the errors, deletes the saved data and saves the initial state.')
  .example(val('result', 'returns null'))
  .example(val('result', 'throws'))
  .run(async ctx => {
    const p = new TestPersistor();
    const failed = ctx.example.val('result') === 'throws';
    const recoveryError = new Error('Backup unavailable');
    if (failed) p.recoverState.mockRejectedValue(recoveryError);
    else p.recoverState.mockResolvedValue(null);
    const { store, errors } = start(p);
    await store.ready();
    expect(p.recoverState).toHaveBeenCalledWith(readError);
    expect(errors).toHaveLength(failed ? 2 : 1);
    expect(errors).toContain(readError);
    if (failed) expect(errors).toContain(recoveryError);
    expect(p.deleteState).toHaveBeenCalledTimes(1);
    expect(p.saveInitialState).toHaveBeenCalledWith(initial);
    expect(store.state).toBe(initial);
  });

Bdd(feature)
  .scenario('A failed save does not discard a recovered state.')
  .given('The persistor restores a backup but cannot save it.')
  .when('The store becomes ready.')
  .then('The recovered state is available and only the save error is reported.')
  .and('The next change saves the entire state.')
  .run(async () => {
    const p = new TestPersistor();
    const saveError = new Error('Disk full');
    p.saveInitialState.mockRejectedValue(saveError);
    const { store, errors } = start(p);
    await store.ready();
    expect(errors).toEqual([saveError]);
    expect(store.state).toBe(backup);
    expect(p.deleteState).not.toHaveBeenCalled();
    expect(store.getLastPersistedStateFromPersistor()).toBeNull();
    expect(p.persistDifference).not.toHaveBeenCalled();
    const next = { count: 43 };
    store.dispatch(new UpdateStateAction<State>(() => next));
    expect(p.persistDifference).toHaveBeenCalledWith(null, next);
  });

Bdd(feature)
  .scenario('Shutdown during recovery prevents late writes or deletion.')
  .given('Recovery is still in progress.')
  .when('The store shuts down before recovery returns a state or null.')
  .then('The store does not apply, save or delete anything.')
  .run(async () => {
    for (const state of [backup, null]) {
      const p = new TestPersistor();
      let finish!: () => void;
      const waiting = new Promise<void>(resolve => { finish = resolve; });
      p.recoverState.mockImplementation(async () => { await waiting; return state; });
      const { store } = start(p);
      await Promise.resolve();
      expect(p.recoverState).toHaveBeenCalledTimes(1);
      const shutdown = store.shutdown();
      finish();
      await Promise.all([shutdown, store.ready()]);
      expect(p.deleteState).not.toHaveBeenCalled();
      expect(p.saveInitialState).not.toHaveBeenCalled();
      expect(store.state).toBe(initial);
    }
  });
