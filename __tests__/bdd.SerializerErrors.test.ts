import { afterEach, expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { Serializer, StoreException } from '../src';

reporter(new FeatureFileReporter());

const feature = new Feature('Serializer errors');

class Item {}
class Task { static readonly typeName = 'Item'; }
class Other {}

afterEach(() => Serializer.clearRegisteredClasses());

Bdd(feature)
  .scenario('Registration rejects conflicting saved names before any data is read.')
  .given('Two different classes with the same saved name.')
  .when('The app registers both classes together or in separate calls.')
  .then('A StoreException identifies the name and the failed call registers nothing.')
  .run(async () => {
    const item = Serializer.serialize(new Item());
    expect(() => Serializer.registerClasses([Item, Task])).toThrow(StoreException);
    expect(() => Serializer.deserialize(item)).toThrow(/not found/);

    Serializer.registerClasses([Item]);
    const register = () => Serializer.registerClasses([Other, Task]);
    expect(register).toThrow(StoreException);
    expect(register).toThrow('Item');
    expect(Serializer.deserialize(item)).toBeInstanceOf(Item);
    expect(() => Serializer.deserialize(Serializer.serialize(new Other()))).toThrow(/not found/);
  });

Bdd(feature)
  .scenario('Classes supplied for a single read must have unambiguous names.')
  .given('Two different classes with the same saved name.')
  .when('Both are supplied for one read or one is already registered.')
  .then('A StoreException prevents the wrong class from being restored.')
  .and('Supplying the same class more than once is allowed.')
  .run(async () => {
    const item = Serializer.serialize(new Item());
    expect(() => Serializer.deserialize(item, [Item, Task])).toThrow(StoreException);
    Serializer.registerClasses([Item, Item]);
    Serializer.registerClasses([Item]);
    expect(() => Serializer.deserialize(item, [Task])).toThrow(StoreException);
    expect(Serializer.deserialize(item, [Item])).toBeInstanceOf(Item);
  });

Bdd(feature)
  .scenario('The serializer reports unsupported values and unknown types as StoreExceptions.')
  .given('Values that cannot be saved and saved types that cannot be restored.')
  .when('The app tries to serialize or deserialize them.')
  .then('Each operation throws a StoreException.')
  .run(async () => {
    class Reserved { static readonly typeName = '@Item'; }
    class Pattern extends RegExp {}
    const cycle: unknown[] = [];
    cycle.push(cycle);
    for (const value of [cycle, new WeakMap(), new Reserved(), new Pattern('a'), Symbol()]) {
      expect(() => Serializer.serialize(value)).toThrow(StoreException);
    }
    expect(() => Serializer.deserialize('{"*type":"@Unknown"}')).toThrow(StoreException);
    expect(() => Serializer.deserialize(Serializer.serialize(new Item()))).toThrow(StoreException);
  });
