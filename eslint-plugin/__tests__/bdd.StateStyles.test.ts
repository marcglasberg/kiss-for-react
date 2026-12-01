import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import plugin from '../src/index';
import { lint } from '../testing/lint';

reporter(new FeatureFileReporter());
const feature = new Feature('Lint state styles');

Bdd(feature)
  .scenario('Projects can require either class state or plain object state at each root state use.')
  .given('A class state and a plain object state used by stores and actions.')
  .when('The selected state style rule checks the root state.')
  .then('Only the other state style receives warnings, without conversion fixes.')
  .example(val('Types', false))
  .example(val('Types', true))
  .run(async ctx => {
    for (const [rule, declaration, expected] of [
      ['prefer-class-state', 'type State = {readonly count: number};', 6],
      ['prefer-class-state', 'class State {readonly count = 0;}', 0],
      ['prefer-plain-object-state', 'class State {readonly count = 0;}', 6],
      ['prefer-plain-object-state', 'interface State {readonly count: number}', 0],
    ] as const) {
      const code = `import {createStore as makeStore, Store, KissAction, configureActions, createAction} from 'kiss-for-react';
${declaration}
const store = makeStore<State>({initialState: null!});
const other = new Store<State>({initialState: null!});
let typed: Store<State>;
class Action extends KissAction<State> {reduce(){return null;}}
const create = configureActions<State>();
const Do = () => createAction<State, {}>({type: Do, reduce(){return null;}});`;
      const result = lint(rule, code, {types: ctx.example.val('Types')});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toHaveLength(expected);
      expect(result.fixed).toBe(code);
      expect(result.messages.every(m => m.messageId === 'style' && m.suggestions.length === 0)).toBe(true);
    }
  });

Bdd(feature)
  .scenario('Inferred states and local type aliases receive the same style checks as explicit state types.')
  .given('Namespace imports, object values, class instances, and aliases in the same file.')
  .when('The rules check store creation without explicit type arguments.')
  .then('Each store with the other state style receives one warning.')
  .example(val('Types', false))
  .example(val('Types', true))
  .run(async ctx => {
    const code = `import * as kiss from 'kiss-for-react/server';
class Model {readonly count = 0;}
type Alias = Model;
const plain = {count: 0};
const instance = new Model();
kiss.createStore({initialState: plain});
new kiss.Store({initialState: {count: 1} as const});
kiss.createStore({initialState: instance});
kiss.createStore<Alias>({initialState: instance});`;
    for (const rule of ['prefer-class-state', 'prefer-plain-object-state']) {
      const result = lint(rule, code, {types: ctx.example.val('Types')});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toHaveLength(2);
    }
  });

Bdd(feature)
  .scenario('Type information resolves state imported from another file and state returned by a factory.')
  .given('An imported class and an imported plain object type with a state factory.')
  .when('The rules check the stores with and without type information.')
  .then('Imported state styles are checked only when type information identifies them.')
  .run(async () => {
    const files = {'state.ts': `export class Model {readonly count = 0;}
export interface Plain {readonly count: number}
export function initial(): Plain {return {count: 0};}`};
    const code = `import {createStore} from 'kiss-for-react';
import {Model, Plain, initial} from './state';
createStore<Model>({initialState: new Model()});
createStore<Plain>({initialState: initial()});
createStore({initialState: initial()});`;
    for (const types of [false, true]) {
      expect(lint('prefer-class-state', code, {types, files}).messages).toHaveLength(types ? 2 : 0);
      expect(lint('prefer-plain-object-state', code, {types, files}).messages).toHaveLength(types ? 1 : 0);
    }
  });

Bdd(feature)
  .scenario('State style rules leave nested values, unrelated APIs, and unknown state styles alone.')
  .given('Nested classes and objects, primitive and array states, a generic state, and unrelated stores.')
  .when('Both state style rules check the code.')
  .then('Only the root application state style is considered.')
  .example(val('Types', false))
  .example(val('Types', true))
  .run(async ctx => {
    const code = `import {createStore, KissAction} from 'kiss-for-react';
class Item {readonly name = 'A';}
class Root {readonly nested = {name: 'A'};}
type Plain = {readonly nested: Item};
createStore<Plain>({initialState: {nested: new Item()}});
createStore<Root>({initialState: new Root()});
createStore({initialState: 1});
createStore({initialState: [] as number[]});
createStore({initialState: new Date()});
function generic<T>(initialState: T) {return createStore<T>({initialState});}
const unrelated = {createStore: (value: unknown) => value};
unrelated.createStore({initialState: {}});`;
    for (const rule of ['prefer-class-state', 'prefer-plain-object-state']) {
      const result = lint(rule, code, {types: ctx.example.val('Types')});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toHaveLength(1);
    }
  });

Bdd(feature)
  .scenario('The recommended configuration selects class state and leaves plain object state opt-in.')
  .given('The plugin exports both state style rules.')
  .when('A project reads the recommended configuration.')
  .then('Class state is enabled as a warning and plain object state is not enabled.')
  .run(async () => {
    expect(plugin.rules['prefer-class-state']).toBeDefined();
    expect(plugin.rules['prefer-plain-object-state']).toBeDefined();
    expect(plugin.configs.recommended.rules?.['kiss-for-react/prefer-class-state']).toBe('warn');
    expect(plugin.configs.recommended.rules?.['kiss-for-react/prefer-plain-object-state']).toBeUndefined();
  });
