import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { createStore, stateClass, StoreException } from '../src';

import * as ts from 'typescript';
import { runInNewContext } from 'vm';

reporter(new FeatureFileReporter());
const feature = new Feature('Optional state class decorator');

Bdd(feature)
  .scenario('The state class decorator preserves the class and its instances.')
  .given('A class with constructor arguments, a static member, and a method.')
  .when('The class is annotated and an instance is used as store state.')
  .then('The decorator leaves the instance unfrozen and the store keeps the same instance.')
  .run(async () => {
    class Original {
      static label = 'user';
      constructor(public name: string) {}
      greeting() { return this.name; }
    }
    expect(stateClass(Original)).toBeUndefined();
    @stateClass
    class User extends Original {}
    const user = new User('Mary');
    expect(user).toBeInstanceOf(Original);
    expect(User.label).toBe('user');
    expect(user.greeting()).toBe('Mary');
    expect(Object.isFrozen(user)).toBe(false);
    user.name = 'John';
    expect(user.greeting()).toBe('John');
    const store = createStore({initialState: user});
    expect(store.state).toBe(user);
    expect(store.state.greeting()).toBe('John');
  });

Bdd(feature)
  .scenario('The decorator preserves behavior with modern and legacy decorator compilation.')
  .given('An annotated class compiled with modern decorators and with experimentalDecorators.')
  .when('Each compiled class is instantiated.')
  .then('Both instances retain their constructor arguments and methods.')
  .run(async () => {
    for (const experimentalDecorators of [false, true]) {
      const greeting = compile(`
        @stateClass
        class User {
          constructor(public readonly name: string) {}
          greeting() { return this.name; }
        }
        new User('Mary').greeting();
      `, experimentalDecorators);
      expect(greeting).toBe('Mary');
    }
  });

function compile(source: string, experimentalDecorators: boolean) {
  const result = ts.transpileModule(source, {
    compilerOptions: {target: ts.ScriptTarget.ES2022, experimentalDecorators},
    reportDiagnostics: true,
  });
  expect(result.diagnostics).toEqual([]);
  return runInNewContext(result.outputText, {stateClass});
}

Bdd(feature)
  .scenario('The named decorator works with modern and legacy decorators.')
  .given('A class with a saved name and subclasses that specify their own names.')
  .when('The compiler uses either decorator format.')
  .then('Each class keeps its own name and its methods, including when both names match.')
  .run(async () => {
    for (const legacy of [false, true]) {
      const names = compile(`
        @stateClass('Base') class Parent { greet() { return 'Hello'; } }
        @stateClass('Child') class Child extends Parent {}
        @stateClass('Old') class Renamed extends Parent { static readonly typeName = 'Old'; }
        @stateClass class Other extends Parent { static readonly typeName = 'Other'; }
        [Reflect.get(Parent, 'typeName'), Reflect.get(Child, 'typeName'),
          Renamed.typeName, Other.typeName, new Child().greet()];
      `, legacy);
      expect(names).toEqual(['Base', 'Child', 'Old', 'Other', 'Hello']);
    }
  });

Bdd(feature)
  .scenario('Different names for the same class are rejected in both decorator formats.')
  .given('A class with different names in the decorator and the static field.')
  .when('The class is defined.')
  .then('A StoreException identifies the class and both names.')
  .run(async () => {
    for (const legacy of [false, true]) {
      const define = () => compile(`
        @stateClass('Task') class Item { static readonly typeName = 'Todo'; }
      `, legacy);
      expect(define).toThrow(StoreException);
      expect(define).toThrow(/Item.*Task.*Todo/);
    }
  });

Bdd(feature)
  .scenario('The decorator rejects invalid saved names.')
  .given('An empty name, a reserved name or a value that is not a string.')
  .when('The class is defined.')
  .then('Kiss throws a StoreException.')
  .run(async () => {
    for (const name of ["''", "'@Map'", '123', 'null']) {
      expect(() => compile('@stateClass(' + name + ') class Item {}', false)).toThrow(StoreException);
    }
  });
