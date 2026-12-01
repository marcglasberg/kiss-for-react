import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import plugin from '../src/index';
import { lint } from '../testing/lint';

reporter(new FeatureFileReporter());
const feature = new Feature('Lint action styles');
const classRule = 'prefer-class-actions';
const functionRule = 'prefer-function-actions';

Bdd(feature)
  .scenario('Class style reports each function action at its name and leaves class actions alone.')
  .given('Direct and configured creators, renamed imports, namespace imports, and local aliases.')
  .when('The class style rule checks arrow functions, function declarations, and function expressions.')
  .then('Each function action has one warning and no conversion fix or suggestion.')
  .example(val('Types', false))
  .example(val('Types', true))
  .run(async ctx => {
    const code = `import {createAction as direct, configureActions as configure, KissAction} from 'kiss-for-react';
import * as kiss from 'kiss-for-react/server';
const createAction = configure<number>();
const renamed = createAction;
const namespaceCreator = kiss.configureActions<number>();
const Arrow = () => createAction({type:Arrow, reduce():null{return null;}});
function Ordinary(): KissAction<number> {return direct({type:Ordinary, reduce():null{return null;}});}
const Expression = function inner() {return renamed({type:Expression, reduce():null{return null;}});};
const Namespace = (): KissAction<number> => kiss.createAction({type:Namespace, reduce():null{return null;}});
const ConfiguredNamespace = () => namespaceCreator({type:ConfiguredNamespace, reduce():null{return null;}});
class Existing extends KissAction<number> {reduce(){return null;}}
const makeExisting = () => new Existing();
Arrow(); Ordinary(); makeExisting();
export {Arrow, Ordinary};`;
    const result = lint(classRule, code, {types: ctx.example.val('Types')});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(({text, line, messageId}) => ({text, line, messageId}))).toEqual(
      ['Arrow', 'Ordinary', 'Expression', 'Namespace', 'ConfiguredNamespace'].map((text, index) =>
        ({text, line: index + 6, messageId: 'preferClass'})));
    expect(result.messages.every(message => message.suggestions.length === 0)).toBe(true);
    expect(result.fixed).toBe(code);
  });

Bdd(feature)
  .scenario('A factory with several action definitions receives only one style warning.')
  .given('One factory returns a different action definition for each branch.')
  .when('The class style rule checks the factory and its repeated uses.')
  .then('Only the factory name receives a warning.')
  .run(async () => {
    const code = `import {configureActions} from 'kiss-for-react';
const createAction = configureActions<number>();
function Choice(yes: boolean) {
  if (yes) return createAction({type:Choice, reduce():number{return 1;}});
  return createAction({type:Choice, reduce():null{return null;}});
}
Choice(true); Choice(false);`;
    for (const types of [false, true]) {
      const result = lint(classRule, code, {types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages.map(message => message.text)).toEqual(['Choice']);
    }
  });

Bdd(feature)
  .scenario('Type information follows configured helpers and direct creators through application exports.')
  .given('An application module exports a configured helper and re-exports the direct Kiss creator.')
  .when('The class style rule checks factories using named and namespace imports from a second module.')
  .then('The factories are reported only when the imported origins can be established.')
  .run(async () => {
    const files = {
      'configured.ts': `import {configureActions} from 'kiss-for-react';
export const make = configureActions<number>();
export {createAction as direct} from 'kiss-for-react/server';`,
      'barrel.ts': `export {make as action, direct} from './configured';`,
    };
    const code = `import {action} from './barrel';
import * as app from './barrel';
import type {KissAction} from 'kiss-for-react';
const Named = () => action({type:Named, reduce():null{return null;}});
const Namespace = () => app.action({type:Namespace, reduce():null{return null;}});
function Direct(): KissAction<number> {return app.direct({type:Direct, reduce():null{return null;}});}`;
    const result = lint(classRule, code, {files});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(message => message.text)).toEqual(['Named', 'Namespace', 'Direct']);
    expect(lint(classRule, code, {files, types: false}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Function style reports concrete classes that directly extend the Kiss action class.')
  .given('Named and namespace imports, a constant alias, and named and anonymous class expressions.')
  .when('The function style rule checks the action definitions.')
  .then('Each concrete action is reported once at its name without a conversion fix or suggestion.')
  .example(val('Types', false))
  .example(val('Types', true))
  .run(async ctx => {
    const code = `import {KissAction as Action} from 'kiss-for-react';
import * as kiss from 'kiss-for-react/server';
const Alias = Action;
class Named extends Action<number> {reduce(){return null;}}
class Namespace extends kiss.KissAction<number> {reduce(){return null;}}
const Expression = class Inner extends Alias<number> {reduce(){return null;}};
const Anonymous = class extends Action<number> {reduce(){return null;}};
const makeNamed = () => new Named();
new Named(); new Namespace(); makeNamed();`;
    const result = lint(functionRule, code, {types: ctx.example.val('Types')});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(({text, line, messageId}) => ({text, line, messageId}))).toEqual(
      ['Named', 'Namespace', 'Inner', 'Anonymous'].map((text, index) =>
        ({text, line: index + 4, messageId: 'preferFunction'})));
    expect(result.messages.every(message => message.suggestions.length === 0)).toBe(true);
    expect(result.fixed).toBe(code);
  });

Bdd(feature)
  .scenario('Custom inheritance and abstract action classes keep their class definitions.')
  .given('Abstract and concrete custom bases, subclasses, and an imported base with shared behavior.')
  .when('The function style rule checks the classes with and without type information.')
  .then('Only the concrete class that directly extends KissAction receives a warning.')
  .run(async () => {
    const files = {'base.ts': `import {KissAction} from 'kiss-for-react';
export abstract class Base extends KissAction<number> {before(){this.log('prepare');}}`};
    const code = `import {KissAction} from 'kiss-for-react';
import {Base as Imported} from './base';
abstract class Abstract extends KissAction<number> {}
class Concrete extends KissAction<number> {reduce(){return null;}}
class FromAbstract extends Abstract {reduce(){return null;}}
class FromConcrete extends Concrete {}
class Indirect extends FromAbstract {}
class FromImported extends Imported {reduce(){return null;}}
const Expression = class extends Imported {reduce(){return null;}};`;
    for (const types of [false, true]) {
      const result = lint(functionRule, code, {files, types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages.map(message => message.text)).toEqual(['Concrete']);
    }
  });

Bdd(feature)
  .scenario('Re-exporting KissAction does not make it a custom base class.')
  .given('Application modules re-export KissAction and an unrelated class with the same name.')
  .when('The function style rule resolves named and namespace imports with type information.')
  .then('Only actions extending the actual Kiss export receive warnings.')
  .run(async () => {
    const files = {
      'base.ts': `export {KissAction as Action} from 'kiss-for-react/server';`,
      'barrel.ts': `export {Action as Base} from './base';`,
      'unrelated.ts': `export class KissAction {reduce(){return null;}}`,
    };
    const code = `import {Base} from './barrel';
import * as app from './barrel';
import {KissAction} from './unrelated';
class Named extends Base<number> {reduce(){return null;}}
class Namespace extends app.Base<number> {reduce(){return null;}}
class Other extends KissAction {reduce(){return null;}}`;
    const result = lint(functionRule, code, {files});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(message => message.text)).toEqual(['Named', 'Namespace']);
    expect(lint(functionRule, code, {files, types: false}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Specialized Kiss actions and their descendants keep their class definitions.')
  .given('Each specialized action is imported under an alias and subclassed directly and indirectly.')
  .when('The function style rule checks the specialized classes.')
  .then('No specialized action receives a style warning, including imported subclasses.')
  .example(val('Types', false))
  .example(val('Types', true))
  .run(async ctx => {
    const definitions = `import {OptimisticCommand as Command, OptimisticSync as Sync,
OptimisticSyncWithPush as PushSync, ServerPush as Push, LoadPages as Pages} from 'kiss-for-react';
export class CommandAction extends Command<number, number> {
  getValueFromState(state:number){return state;}
  optimisticValue(){return 1;}
  applyValueToState(state:number, value:number){return value;}
  async sendCommandToServer(){return null;}
}
export class SyncAction extends Sync<number, number> {
  valueToApply(){return 1;}
  applyOptimisticValueToState(state:number, value:number){return value;}
  getValueFromState(state:number){return state;}
  async sendValueToServer(){return null;}
}
export class PushSyncAction extends PushSync<number, number> {
  valueToApply(){return 1;}
  applyOptimisticValueToState(state:number, value:number){return value;}
  getValueFromState(state:number){return state;}
  async sendValueToServer(){return null;}
  getServerRevisionFromState(){return 0;}
}
export class PushAction extends Push<number> {
  associatedAction(){return PushSyncAction;}
  pushMetadata(){return {serverRevision:1, localRevision:1, deviceId:1};}
  applyServerPushToState(state:number){return state;}
  getServerRevisionFromState(){return 0;}
}
export class PagesAction extends Pages<number, number[], number> {
  getPagesFromState(){return null;}
  applyPagesToState(state:number){return state;}
  initialPageParam(){return 0;}
  loadPage(){return [];}
  nextPageParam(){return null;}
}
class CommandChild extends CommandAction {}
class SyncChild extends SyncAction {}
class PushSyncChild extends PushSyncAction {}
class PushChild extends PushAction {}
class PagesChild extends PagesAction {}`;
    const types = ctx.example.val('Types') as boolean;
    const result = lint(functionRule, definitions, {types});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages).toEqual([]);
    const imported = lint(functionRule, `import * as app from './specialized';
class Command extends app.CommandAction {}
class Sync extends app.SyncAction {}
class PushSync extends app.PushSyncAction {}
class Push extends app.PushAction {}
class Pages extends app.PagesAction {}`, {types, files: {'specialized.ts': definitions}});
    expect(imported.typeErrors).toEqual([]);
    expect(imported.messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Unrelated names, state classes, and unknown bases do not select an action style.')
  .given('Unrelated creators and classes, shadowed Kiss imports, and an unresolved base.')
  .when('Both style rules check the code separately.')
  .then('Neither rule reports an unrelated definition or guesses the missing base type.')
  .run(async () => {
    const code = `import {KissAction, createAction, configureActions} from 'kiss-for-react';
function unrelated() {
  class KissAction {reduce(){return null;}}
  class State extends KissAction {reduce(){return null;}}
  const createAction = (definition:object) => definition;
  const configureActions = () => createAction;
  const make = configureActions();
  const A = () => createAction({type:A, reduce(){return null;}});
  const B = () => make({type:B, reduce(){return null;}});
}
class Plain {reduce(){return null;}}
// @ts-expect-error An unresolved base must not cause a style warning.
class Unknown extends MissingBase {reduce(){return null;}}`;
    for (const types of [false, true]) for (const rule of [classRule, functionRule]) {
      const result = lint(rule, code, {types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('Action uses and factories of existing class instances do not define a new action style.')
  .given('Imported actions used by dispatch, hooks, class instance factories, and re-exports.')
  .when('Both style rules check the action uses separately.')
  .then('Neither rule reports an action use or an import.')
  .run(async () => {
    const files = {'actions.ts': `import {KissAction, configureActions} from 'kiss-for-react';
export class Existing extends KissAction<number> {constructor(readonly amount:number){super();} reduce(){return null;}}
const createAction = configureActions<number>();
export const Functional = () => createAction({type:Functional, reduce():null{return null;}});`};
    const code = `import {Existing, Functional} from './actions';
import {Store, useIsWaiting} from 'kiss-for-react';
declare const store: Store<number>;
const makeExisting = (amount:number) => new Existing(amount);
function ordinaryFactory() {return new Existing(1);}
store.dispatch(new Existing(1)); store.dispatch(Functional());
function Component(){return useIsWaiting(Existing);}
export {Existing, Functional};`;
    for (const types of [false, true]) for (const rule of [classRule, functionRule]) {
      const result = lint(rule, code, {types, files});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('Function style accepts function actions and class style accepts class actions.')
  .given('One valid definition of each action style.')
  .when('Each definition is checked with its matching style rule.')
  .then('Both definitions pass.')
  .run(async () => {
    for (const types of [false, true]) {
      expect(lint(classRule, `import {KissAction} from 'kiss-for-react';
class Action extends KissAction<number> {reduce(){return null;}}`, {types}).messages).toEqual([]);
      expect(lint(functionRule, `import {configureActions} from 'kiss-for-react';
const createAction = configureActions<number>();
const Action = () => createAction({type:Action, reduce():null{return null;}});`, {types}).messages).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('The recommended configuration selects class style and exposes function style as an option.')
  .given('The plugin exports its rules and recommended configuration.')
  .when('A project reads the style rule settings.')
  .then('Both rules exist, only class style is enabled, and neither rule provides conversion fixes.')
  .run(async () => {
    expect(plugin.rules[classRule]).toBeDefined();
    expect(plugin.rules[functionRule]).toBeDefined();
    expect(plugin.configs.recommended.rules?.[`kiss-for-react/${classRule}`]).toBe('warn');
    expect(plugin.configs.recommended.rules?.[`kiss-for-react/${functionRule}`]).toBeUndefined();
    for (const rule of [classRule, functionRule] as const) {
      expect(plugin.rules[rule].meta.fixable).toBeUndefined();
      expect(plugin.rules[rule].meta.hasSuggestions).not.toBe(true);
    }
  });
