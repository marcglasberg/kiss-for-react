import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { lint } from '../testing/lint';
import plugin from '../src';

reporter(new FeatureFileReporter());
const feature = new Feature('Lint: missing-type-name');

Bdd(feature)
  .scenario('The optional rule checks the state and its nested classes independently of decorators.')
  .given('An annotated state with a list of items and an unrelated service.')
  .when('The project enables the rule.')
  .then('Only state classes without their own saved name are reported.')
  .example(val('Types', true))
  .example(val('Types', false))
  .run(async ctx => {
    const code = `import { stateClass } from 'kiss-for-react';
class Service {}
class Base { static readonly typeName: string = 'Base'; }
class Item extends Base {}
@stateClass class State { readonly items: Item[] = []; }`;
    const result = lint('missing-type-name', code, {types: ctx.example.val('Types') as boolean});
    expect(result.messages.map(m => m.text)).toEqual(['Item', 'State']);
    expect(result.typeErrors).toEqual([]);
    expect(plugin.configs.recommended.rules?.['kiss-for-react/missing-type-name']).toBeUndefined();
  });

Bdd(feature)
  .scenario('The store identifies a nested class in a different file.')
  .given('A Store<AppState> with an array of items declared in another file.')
  .when('The item file is linted with type information.')
  .then('The rule reports the missing typeName even without decorators.')
  .run(async () => {
    const result = lint('missing-type-name', 'export class Item {}', {
      filename: 'item.ts',
      files: {
        'store.ts': `import type { Store } from 'kiss-for-react';
import type { Item } from './item';
class AppState { readonly items: Item[] = []; }
export declare const store: Store<AppState>;`,
      },
    });
    expect(result.messages.map(m => m.text)).toEqual(['Item']);
    expect(result.typeErrors).toEqual([]);
  });

Bdd(feature)
  .scenario('Only a usable static name satisfies the rule.')
  .given('Classes with instance fields, invalid names, a stable name and a static getter.')
  .when('The classes are linted.')
  .then('Only classes with a missing or invalid name get a warning.')
  .run(async () => {
    const code = `import { stateClass } from 'kiss-for-react';
@stateClass class Instance { readonly typeName = 'Instance'; }
@stateClass class Empty { static readonly typeName = ''; }
@stateClass class Reserved { static readonly typeName = '@Map'; }
@stateClass class Wrong { static readonly typeName = 1; }
@stateClass class Renamed { static readonly typeName = 'Original'; }
@stateClass class Getter { static get typeName() { return 'Getter'; } }`;
    expect(lint('missing-type-name', code).messages.map(m => m.text))
      .toEqual(['Instance', 'Empty', 'Reserved', 'Wrong']);
  });

Bdd(feature)
  .scenario('A named Kiss decorator supplies the saved name.')
  .given('Classes with named, bare and unrelated decorators and a nested class.')
  .when('The rule checks the classes with or without type information.')
  .then('It accepts either source of a name and reports missing, invalid and conflicting names.')
  .example(val('Types', true))
  .example(val('Types', false))
  .run(async ctx => {
    const code = `import { stateClass as state } from 'kiss-for-react';
import * as kiss from 'kiss-for-react/server';
function other(name: string) { return (target: Function) => {}; }
class Nested {}
@state('Saved') class State { readonly item = new Nested(); }
@kiss.stateClass('User') class Person {}
@state('Same') class Same { static readonly typeName = 'Same'; }
const saved = 'Old';
@state(saved) class Constant { static readonly typeName = 'Old'; }
@state(saved) class Mismatch { static readonly typeName = 'Other'; }
@state class Bare { static readonly typeName = 'Bare'; }
@state @other('No') class Unnamed {}
@state('') class Empty {}
@state('@Map') class Reserved {}
@state('Old') class Renamed { static readonly typeName = 'New'; }
@state('Valid') class InvalidField { static readonly typeName = ''; }`;
    const result = lint('missing-type-name', code, {types: ctx.example.val('Types') as boolean});
    expect(result.messages.map(m => [m.text, m.messageId])).toEqual([
      ['Nested', 'missing'], ['Mismatch', 'conflict'], ['Unnamed', 'missing'], ['Empty', 'missing'],
      ['Reserved', 'missing'], ['Renamed', 'conflict'], ['InvalidField', 'missing'],
    ]);
    expect(result.typeErrors).toEqual([]);
  });
