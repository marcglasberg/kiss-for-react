import { ClassOrEnum, Serializer } from './Esserializer';
import { getBuiltinTypeByConstructor } from './Esserializer/builtins';
import { getSerializeValueWithClassName } from './Esserializer/serializer';
import { getClassKey, isClass, isNativeFunction } from './Esserializer/general';
import { Persistor } from './Persistor';
import { validateTypeName } from './stateClass';
import { StoreException } from './StoreException';

/**
 * Use it like this:
 *
 * ```ts
 * const store = createStore<State>({
 *   initialState: initialState,
 *   persistor: new MyPersistor(),
 * });
 * ```
 *
 * Example for web:
 * ```
 * return new ClassPersistor<State>(
 *     async () => window.localStorage.getItem('state'),
 *     async (serialized) => window.localStorage.setItem('state', serialized),
 *     async () => window.localStorage.clear(),
 *     [State, TodoList, TodoItem, Filter] // All state classes the app uses.
 *   );
 * ```
 *
 * Example for React Native:
 * ```
 * return new ClassPersistor<State>(
 *     async () => AsyncStorage.getItem('state'),
 *     async (serialized) => AsyncStorage.setItem('state', serialized),
 *     async () => AsyncStorage.clear(),
 *     [State, TodoList, TodoItem, Filter] // All state classes the app uses.
 *   );
 * ```
 *
 * Production builds can shorten class names (`TodoItem` becomes `e`). This is
 * called minification. Different classes can end up with the same name, and
 * the same class can get a different name in the next app version. If
 * `ClassPersistor` used those names, it could restore a saved object as the
 * wrong class or fail to restore it at all.
 *
 * For this reason, `ClassPersistor` requires each custom class in
 * `classesToSerialize` to have its own stable name, even when minification
 * is disabled. Keep that name across builds and class renames so older
 * saved data can still be read.
 *
 * Give each class a stable name with a static `typeName`:
 *
 * ```ts
 * class TodoItem {
 *   static readonly typeName = 'TodoItem';
 *   ...
 * }
 * ```
 *
 * If you use decorators, `@stateClass('TodoItem')` can supply the name instead.
 * Each subclass needs its own name. The constructor throws a StoreException
 * for missing, invalid or duplicate names. Built-in types need no name.
 *
 * To catch missing names before you run the app, set the ESLint rule
 * `'kiss-for-react/missing-type-name': 'warn'`. It is off by default.
 * It also reports conflicting names in `typeName` and `@stateClass`.
 */
export class ClassPersistor<St> extends Persistor<St> {

  constructor(
    /**
     * Returns the serialized state. You can use this to load from localStorage or IndexedDB
     * (in React web), or AsyncStorage (in React Native) or other.
     * It should return a Promise that resolves to the serialized state, or to null if the state
     * is not yet persisted.
     */
    public loadSerialized: () => Promise<string | null>,
    //
    /**
     * Saves the given serialized state. You can use this to save to localStorage or IndexedDB
     * (in React web), or AsyncStorage (in React Native) or other.
     * It should return a Promise that resolves when the state is saved.
     */
    public saveSerialized: (serialized: string) => Promise<void>,
    //
    /**
     * Deletes the serialized state. You can use this to delete from the localStorage or IndexedDB
     * (in React web), or AsyncStorage (in React Native) or other.
     * It should return a Promise that resolves when the state is deleted.
     */
    public deleteSerialized: () => Promise<void>,
    //
    /**
     * You HAVE to list here all the custom classes that are part of your state, directly or
     * indirectly. Note: You don't need to list native JavaScript classes, like Date.
     * For example, suppose you have a class `State` that has a property `todoList` of
     * type `TodoList`.
     * And the class `TodoList` has a property `items` of type `Array<TodoItem>`.
     * Then you have to list all three classes here: `[State, TodoList, TodoItem]`.
     */
    public classesToSerialize: Array<ClassOrEnum>
  ) {
    super();
    this.checkClassNames();
  }

  // Also check nested values on save, even if the app omitted a class from the list.
  private static stableName(c: {name: string}): string {
    if (!Object.prototype.hasOwnProperty.call(c, 'typeName'))
      throw new StoreException(
        `ClassPersistor requires class "${c.name}" to have its own stable name. ` +
        `Use static readonly typeName = 'TodoItem'; or @stateClass('TodoItem').`);

    const key = getClassKey(c);
    validateTypeName(c, key);
    return key;
  }

  private checkClassNames() {
    const classByKey = new Map<string, ClassOrEnum>();

    for (const c of this.classesToSerialize) {
      if (typeof c !== 'function' || !isClass(c)) continue; // Enums.
      if (isNativeFunction(c) || getBuiltinTypeByConstructor(c)) continue;

      const key = ClassPersistor.stableName(c);
      const previous = classByKey.get(key);
      if (previous !== undefined && previous !== c)
        throw new StoreException(
          `Two different state classes are saved under the same name "${key}". ` +
          `Give one of them a different saved name.`);

      classByKey.set(key, c);
    }
  }

  /**
   * Read the saved state from the persistence. Returns null if the state is not yet persisted.
   * Don't call it yourself: the store calls it once, when it's created, and if there is a
   * saved state, it replaces the store's initial-state. If the saved state can't be read
   * (for example, it's corrupted, or it has a class that is not in `classesToSerialize`),
   * this throws. At startup Kiss then calls `recoverState(error)`. Override it to
   * restore a backup or repair the data. By default it returns null, so Kiss tries
   * to delete the saved state and save the initial state. See `Persistor.recoverState`.
   */
  async readState(): Promise<St | null> {

    // Reads the JSON file as a string.
    const serializedString = await this.loadSerialized();
    if (serializedString === null) return null;

    Serializer.registerClasses(this.classesToSerialize);

    return Serializer.deserialize(serializedString);
  }

  private serializeClassState(state: St): string {
    const serialized = getSerializeValueWithClassName(state, {}, ClassPersistor.stableName);
    return JSON.stringify(serialized);
  }

  /**
   * Save an initial-state to the persistence.
   */
  async saveInitialState(state: St) {
    await this.saveSerialized(this.serializeClassState(state));
  }

  /**
   * Delete the saved state from the persistence.
   */
  async deleteState() {
    return this.deleteSerialized();
  }

  /**
   * We assume the state is small, and we save `newState` everytime, ignoring `lastPersistedState`.
   */
  async persistDifference(_lastPersistedState: St | null, newState: St) {
    await this.saveSerialized(this.serializeClassState(newState));
  }
}

