import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { ClassPersistor, PagedList, stateClass, StoreException } from '../src';
import { Serializer } from '../src/Esserializer';

reporter(new FeatureFileReporter());

const feature = new Feature('ClassPersistor class names');

Bdd(feature)
  .scenario('A class with a typeName is saved under its typeName.')
  .given('A state class with a static typeName that differs from its class name.')
  .when('The state is saved by the ClassPersistor, and then read back.')
  .then('The saved text uses the typeName.')
  .and('The state read back is an instance of the same class.')
  .run(async (_) => {
    const storage = new MemoryStorage();
    const persistor = storage.persistor<Renamed>([Renamed]);

    await persistor.saveInitialState(new Renamed(7));
    expect(storage.serialized).toContain('"StableKey"');
    expect(storage.serialized).not.toContain('"Renamed"');

    const read = await persistor.readState();
    expect(read).toBeInstanceOf(Renamed);
    expect(read!.value).toBe(7);
  });

Bdd(feature)
  .scenario('Two classes with the same minified name are read back as the right classes, when both have a typeName.')
  .given('Two different state classes, both named "e", as a minifier would name them.')
  .and('Each one has its own typeName.')
  .when('The state is saved by the ClassPersistor, and then read back.')
  .then('Each object is read back as an instance of its own class.')
  .run(async (_) => {
    const A = makeClassNamedE('A');
    const B = makeClassNamedE('B');
    expect(A.name).toBe('e');
    expect(B.name).toBe('e');

    const storage = new MemoryStorage();
    const persistor = storage.persistor<any>([A, B]);

    await persistor.saveInitialState([new A(), new B()]);
    const read = await persistor.readState();

    expect(read[0]).toBeInstanceOf(A);
    expect(read[1]).toBeInstanceOf(B);
  });

Bdd(feature)
  .scenario('ClassPersistor rejects a missing typeName in every build.')
  .given('A class named <Name> with no typeName.')
  .when('The app creates a ClassPersistor.')
  .then('A StoreException identifies the class and explains how to add typeName.')
  .example(val('Name', 'TodoItem'))
  .example(val('Name', 'myState'))
  .example(val('Name', 'e'))
  .run(async ctx => {
    const name = ctx.example.val('Name');
    const storage = new MemoryStorage();
    const create = () => storage.persistor([makeClassNamed(name)]);
    expect(create).toThrow(StoreException);
    expect(create).toThrow(name);
    expect(create).toThrow('static readonly typeName');
  });

Bdd(feature)
  .scenario('A reserved typeName cannot be used for a custom class.')
  .given('A class whose typeName starts with @.')
  .when('The app creates a ClassPersistor.')
  .then('The persistor reports the invalid name before saving anything.')
  .run(async () => {
    class BadName { static readonly typeName = '@Date'; }
    expect(() => new MemoryStorage().persistor([BadName])).toThrow(StoreException);
  });

Bdd(feature)
  .scenario('PagedList preserves the storage format of Pages.')
  .given('A list with one loaded page.')
  .when('The app saves the state and reads it using PagedList.')
  .then('The stored type is still Pages and the restored list retains its data.')
  .run(async () => {
    const storage = new MemoryStorage();
    const persistor = storage.persistor<PagedList<string>>([PagedList]);
    await persistor.saveInitialState(new PagedList<string>(['first'], [1], true));
    expect(storage.serialized).toContain('"Pages"');
    const list = await storage.persistor<PagedList<string>>([PagedList]).readState();
    expect(list).toBeInstanceOf(PagedList);
    expect(list!.pages).toEqual(['first']);
    expect(list!.pageParams).toEqual([1]);
    expect(list!.hasNextPage).toBe(true);
  });

Bdd(feature)
  .scenario('A built-in class may be listed, also when class names are minified.')
  .given('The listed classes are a state class with a typeName, and the built-in <Builtin>.')
  .when('The ClassPersistor is created.')
  .and('A state with a <Builtin> is saved by the ClassPersistor, and then read back.')
  .then('Creating the ClassPersistor does not throw.')
  .and('The <Builtin> is read back.')
  .example(val('Builtin', 'Date'))
  .example(val('Builtin', 'Map'))
  .run(async (ctx) => {
    const builtin = ctx.example.val('Builtin');
    const value = builtin === 'Date' ? new Date(1234567) : new Map([['a', 1]]);
    const storage = new MemoryStorage();

    const persistor = storage.persistor<any>([Renamed, builtin === 'Date' ? Date : Map]);
    await persistor.saveInitialState(new Renamed(value as any));
    const read = await persistor.readState();

    expect(read).toBeInstanceOf(Renamed);
    expect(read.value).toEqual(value);
  });

Bdd(feature)
  .scenario('A subclass does not inherit the typeName of its parent class.')
  .given('A state class with a typeName.')
  .and('A subclass of it with no typeName of its own.')
  .when('The ClassPersistor is created with both classes.')
  .then('It throws a StoreException, because the subclass has no typeName.')
  .run(async (_) => {
    const storage = new MemoryStorage();
    expect(() => storage.persistor<any>([Renamed, RenamedChild])).toThrow(StoreException);
  });

Bdd(feature)
  .scenario('A subclass without a typeName is saved under its own class name.')
  .given('A state class with a typeName.')
  .and('A subclass of it with no typeName of its own.')
  .when('The app uses Serializer directly.')
  .then('The serializer restores the subclass using its JavaScript name.')
  .run(async () => {
    const json = Serializer.serialize(new RenamedChild(3));
    expect(Serializer.deserialize(json, [Renamed, RenamedChild])).toBeInstanceOf(RenamedChild);
  });

Bdd(feature)
  .scenario('The ClassPersistor throws when two classes are saved under the same name.')
  .given('Two different state classes that end up with the same name.')
  .when('The ClassPersistor is created with both classes.')
  .then('It throws a StoreException that names the duplicated name.')
  .run(async (_) => {
    const storage = new MemoryStorage();
    expect(() => storage.persistor<any>([Renamed, AlsoStableKey])).toThrow(StoreException);
    expect(() => storage.persistor<any>([Renamed, AlsoStableKey])).toThrow(/StableKey/);
  });

Bdd(feature)
  .scenario('Listing the same class twice is not a problem.')
  .given('A state class listed twice.')
  .when('The ClassPersistor is created.')
  .then('It does not throw.')
  .run(async (_) => {
    const storage = new MemoryStorage();
    expect(() => storage.persistor<any>([Renamed, Renamed])).not.toThrow();
  });

Bdd(feature)
  .scenario('The ClassPersistor throws when a typeName is not a non-empty string.')
  .given('A state class whose typeName is an empty string.')
  .when('The ClassPersistor is created.')
  .then('It throws a StoreException.')
  .run(async (_) => {
    const storage = new MemoryStorage();
    expect(() => storage.persistor<any>([EmptyTypeName])).toThrow(StoreException);
  });

Bdd(feature)
  .scenario('A nested class missing from the list cannot be saved under an unstable name.')
  .given('A state containing an unlisted class without a typeName.')
  .when('The app saves the state.')
  .then('The save fails before overwriting existing data.')
  .run(async () => {
    class Item {}
    const storage = new MemoryStorage();
    storage.serialized = 'previous';
    const persistor = storage.persistor<{ items: Item[] }>([]);
    const state = { items: [new Item()] };
    await expect(persistor.saveInitialState(state)).rejects.toThrow(StoreException);
    await expect(persistor.persistDifference(null, state)).rejects.toThrow('Item');
    expect(storage.serialized).toBe('previous');
  });

Bdd(feature)
  .scenario('A class can switch between a static name and a named decorator without losing saved data.')
  .given('A nested item saved with a static name and a replacement class with the same decorator name.')
  .when('The new class reads the saved item and saves it again.')
  .then('Both versions restore the right class and the same value.')
  .run(async () => {
    @stateClass
    class Original {
      static readonly typeName = 'Item';
      constructor(readonly value: number) {}
    }
    @stateClass('Item')
    class Updated {
      constructor(readonly value: number) {}
      double() { return 2 * this.value; }
    }
    const storage = new MemoryStorage();
    const oldVersion = storage.persistor<Original[]>([Original]);
    await oldVersion.saveInitialState([new Original(7)]);
    const newVersion = storage.persistor<Updated[]>([Updated]);
    const items = (await newVersion.readState())!;
    expect(items[0]).toBeInstanceOf(Updated);
    expect(items[0].double()).toBe(14);
    await newVersion.saveInitialState(items);
    Serializer.clearRegisteredClasses(); // Simulate restarting with the original app version.
    const restored = (await oldVersion.readState())!;
    expect(restored[0]).toBeInstanceOf(Original);
    expect(restored[0].value).toBe(7);
  });

Bdd(feature)
  .scenario('The saved names must be unique across decorators and static fields.')
  .given('Two classes that specify the same saved name in different ways.')
  .when('The app creates a ClassPersistor with both classes.')
  .then('A StoreException identifies the duplicate name.')
  .run(async () => {
    @stateClass('StableKey') class Another {}
    const create = () => new MemoryStorage().persistor([Renamed, Another]);
    expect(create).toThrow(StoreException);
    expect(create).toThrow(/StableKey/);
  });

Bdd(feature)
  .scenario('A named decorator supplies a name without registering the class.')
  .given('A class with a saved name different from its JavaScript name.')
  .when('Serializer reads its data without and then with the class.')
  .then('The saved name is stable and the class must still be supplied or registered.')
  .run(async () => {
    Serializer.clearRegisteredClasses();
    @stateClass('TodoItem')
    class Task { readonly done = false; }
    const text = Serializer.serialize(new Task());
    expect(text).toContain('"TodoItem"');
    expect(() => Serializer.deserialize(text)).toThrow(/TodoItem/);
    expect(Serializer.deserialize(text, [Task])).toBeInstanceOf(Task);
    try {
      Serializer.registerClasses([Task]);
      expect(Serializer.deserialize(text)).toBeInstanceOf(Task);
    } finally {
      Serializer.clearRegisteredClasses();
    }
  });

Bdd(feature)
  .scenario('Each subclass needs its own saved name even if the parent has a named decorator.')
  .given('A parent with a named decorator, a bare subclass and a named subclass.')
  .when('ClassPersistor checks the classes.')
  .then('The bare subclass has no saved name and the named subclass can be restored.')
  .run(async () => {
    @stateClass('Parent') class Base {}
    @stateClass class Unnamed extends Base {}
    @stateClass('Child') class Named extends Base {}
    const storage = new MemoryStorage();
    expect(() => storage.persistor([Base, Unnamed])).toThrow(/Unnamed/);
    const persistor = storage.persistor<Base[]>([Base, Named]);
    await persistor.saveInitialState([new Base(), new Named()]);
    const items = (await persistor.readState())!;
    expect(items[0].constructor).toBe(Base);
    expect(items[1].constructor).toBe(Named);
  });

class MemoryStorage {
  serialized: string | null = null;

  persistor<St>(classes: any[]): ClassPersistor<St> {
    Serializer.clearRegisteredClasses();
    return new ClassPersistor<St>(
      async () => this.serialized,
      async (s) => { this.serialized = s; },
      async () => { this.serialized = null; },
      classes,
    );
  }
}

/** Returns a new class with the given name, and a `value` field. */
function makeClassNamed(name: string): any {
  return {
    [name]: class {
      value = 0;
    },
  }[name];
}

/** Returns a new class whose name is "e", like a minified class. */
function makeClassNamedE(typeName?: string): any {
  const e = class {
  };
  if (typeName !== undefined) (e as any).typeName = typeName;
  return e;
}

class Renamed {
  static readonly typeName = 'StableKey';

  constructor(readonly value: number) {
  }
}

class RenamedChild extends Renamed {
}

class AlsoStableKey {
  static readonly typeName = 'StableKey';
}

class EmptyTypeName {
  static readonly typeName = '';
}
