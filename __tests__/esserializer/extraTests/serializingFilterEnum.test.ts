// The Esserializer code was copied and adapted from the original copyrighted work, MIT licensed, by cshao.
// All credit goes to him. See: https://www.npmjs.com/package/esserializer

import { Serializer } from '../../../src/Esserializer';

enum Filter {
  showAll = 'Showing ALL',
  showCompleted = 'Showing COMPLETED',
  showActive = 'Showing ACTIVE',
}

test('Filter enum', () => {

  const filter = Filter.showActive;

  Serializer.registerClasses([Filter]);

  const serialized = Serializer.serialize(filter);
  const deserialized = Serializer.deserialize(serialized);

  function isFilter(value: any): value is Filter {
    return Object.values(Filter).includes(value);
  }

  expect(isFilter(deserialized)).toBeTruthy();

  const filterDeserialized = deserialized as Filter;
  expect(serialized).toBe('"Showing ACTIVE"');
  expect(filterDeserialized.toString()).toBe('Showing ACTIVE');
});

