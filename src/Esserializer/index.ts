// The Esserializer code was copied and adapted from the original copyrighted work, MIT licensed, by cshao.
// All credit goes to him. See: https://www.npmjs.com/package/esserializer

import DeserializeOptions from './DeserializationOptions';
import SerializeOptions from './SerializeOptions';

import { getSerializeValueWithClassName } from './serializer';
import { deserializeFromParsedObjWithClassMapping, getClassMappingFromClassArray } from './deserializer';

export type ClassOrEnum = { new(...args: any[]): any } | object;

/**
 * Serializes values into JSON text, keeping their classes, and deserializes them back
 * into instances of those classes. Also supports built-in types JSON doesn't, like
 * `undefined`, `NaN`, BigInt, Date, Map, Set, typed arrays, errors and Intl objects.
 */
export class Serializer {

  /** Classes available to every `deserialize` call, in addition to the ones passed to it. */
  private static registeredClasses = getClassMappingFromClassArray();

  /**
   * Makes these classes available to all later deserialize calls.
   * Repeating a class is fine. If two different classes share a saved name,
   * throws a StoreException without registering any classes from this call.
   */
  public static registerClasses(classesOrEnums: Array<ClassOrEnum>) {
    this.registeredClasses = getClassMappingFromClassArray(classesOrEnums, this.registeredClasses);
  }

  /** Clears all globally registered classes. */
  public static clearRegisteredClasses() {
    this.registeredClasses = getClassMappingFromClassArray();
  }

  /**
   * Converts `target` into JSON text. The `target` is not changed.
   * @param target The value to serialize.
   * @param options Serialization options.
   */
  public static serialize(target: any, options: SerializeOptions = {}): string {
    return JSON.stringify(getSerializeValueWithClassName(target, options));
  }

  /**
   * Converts JSON text created by `serialize` back into the original value.
   * Throws a StoreException if two different classes in the combined list share a saved name.
   * @param serializedText The JSON text.
   * @param classes Classes needed to deserialize the text, in addition to the registered ones.
   * @param options Deserialization options.
   */
  public static deserialize(
    serializedText: string,
    classes: Array<ClassOrEnum> = [],
    options: DeserializeOptions = {}): any {
    //
    const mapping = classes.length === 0
      ? this.registeredClasses
      : getClassMappingFromClassArray(classes, this.registeredClasses);
    return deserializeFromParsedObjWithClassMapping(JSON.parse(serializedText), mapping, options);
  }
}
