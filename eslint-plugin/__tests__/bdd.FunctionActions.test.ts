import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { lint } from '../testing/lint';
import plugin from '../src/index';
import {returnCallbacks} from '../../__tests__/fixtures/function-action-inference/return-callbacks.fixture';

reporter(new FeatureFileReporter());
const feature = new Feature('Lint function actions');
const setup = `import { configureActions, KissAction, AsyncReducer } from 'kiss-for-react';
type State = { count: number };
const createAction = configureActions<State>();
`;

Bdd(feature)
  .scenario('A return from an unrelated helper does not depend on the action receiver.')
  .given('A global helper with its own this and a callback that calls that helper with a different receiver.')
  .when('Kiss checks callback return dependencies.')
  .then('No action return warning is emitted for the unrelated receiver.')
  .run(async () => {
    const code = setup + `const helper = function(this: {value:number}) {return this.value;};
      const Add = () => createAction({type:Add, abortDispatch() {return helper.call({value:1}) < 0;}, reduce():null{return null;}});`;
    for (const types of [false,true]) {
      const result = lint('function-action-return-types', code, {types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('Imported reducer annotations cannot conceal the reducer result with any.')
  .given('External reducers annotated as any or Promise of any.')
  .when('The typed Kiss rule resolves those reducer declarations.')
  .then('Each unsafe return annotation produces a Kiss warning at the supplied reducer.')
  .run(async () => {
    const files = {'reducers.ts': 'export function sync(): any {return undefined;} export async function asyncReduce(): Promise<any> {return undefined;}'};
    const code = setup + `import {sync, asyncReduce} from './reducers';
      const A = () => createAction({type:A, reduce:sync});
      const B = () => createAction({type:B, reduce:asyncReduce});
    `;
    expect(lint('function-action-return-types', code, {files}).messages.map(message => message.messageId)).toEqual(['unsafeReturn','unsafeReturn']);
  });

Bdd(feature)
  .scenario('Typed Kiss diagnostics catch indirect inference cycles and aliases that conceal any.')
  .given('A locally configured self-referencing factory and imported aliases of any returns.')
  .when('Kiss inspects the TypeScript program instead of relying only on method spelling.')
  .then('The action gets an inference warning and each hidden any return gets a Kiss warning without a speculative fix.')
  .run(async () => {
    const files = {'hidden.ts': 'export type Hidden = any; export type AsyncHidden = Promise<any>;'};
    const code = `import {configureActions} from 'kiss-for-react'; import type {Hidden, AsyncHidden} from './hidden';
      function scope() {
        type Local = {count:number}; const make = configureActions<Local>();
        const Add = () => make({type:Add, amount:1, helper(){return this.amount;}, reduce():Local{return {count:this.helper()};}});
        return Add;
      }
      const make = configureActions<number>();
      const A = () => make({type:A, get value():Hidden{return 1;}, reduce():null{return null;}});
      const B = () => make({type:B, async reduce():AsyncHidden{return null;}});
    `;
    const result = lint('function-action-return-types', code, {files});
    expect(result.typeErrors.some(error => error.includes("'Add' implicitly has return type 'any'"))).toBe(true);
    expect(result.messages.map(message => message.messageId)).toEqual(['inference','unsafeReturn','unsafeReturn']);
    expect(result.messages.every(message => message.suggestions.length === 0)).toBe(true);
    expect(result.fixed).toBe(code);
  });

Bdd(feature)
  .scenario('Kiss reports return inference risks in every supported overridden callback that returns custom members.')
  .given('Lifecycle and feature callbacks whose results depend on custom fields or helpers.')
  .when('The Kiss return-type rule runs with and without TypeScript information.')
  .then('Each unannotated dependent return gets a Kiss warning and a concrete annotation removes it.')
  .run(async () => {
    for (const {name, args, result, body} of returnCallbacks) for (const types of [false, true]) {
      const code = setup + `const Add = () => createAction({type:Add, amount:1, userId:'Ada',
        meuMetodo() {return this.amount;}, description() {return this.userId;},
        ${name}(${args}) {${body}}, reduce():State{return this.state;}
      });`;
      const invalid = lint('function-action-return-types', code, {types});
      expect({name, types, messages:invalid.messages.map(message => message.messageId)}).toEqual({name, types, messages:['dependentReturn']});
      const fixed = code.replace(`${name}(${args})`, `${name}(${args}): ${result}`);
      const valid = lint('function-action-return-types', fixed, {types});
      expect(valid.messages).toEqual([]);
      expect(valid.typeErrors).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('Kiss reports dependent lifecycle returns and annotations that hide member types.')
  .given('Before and error wrappers returning custom helpers, and annotations using any or unknown.')
  .when('The Kiss rule checks those definitions and equivalent classes.')
  .then('Function action inference risks have Kiss diagnostics and class actions remain unaffected.')
  .run(async () => {
    const code = setup + `import {UserException} from 'kiss-for-react';
      const Before = () => createAction({type:Before, prepare() {return Promise.resolve();}, before() {return this.prepare();}, reduce():null{return null;}});
      const ErrorWrapper = () => createAction({type:ErrorWrapper, makeError() {return new UserException('failed');}, wrapError(error) {return this.makeError();}, reduce():null{return null;}});
      const Internet = () => createAction({type:Internet, makeError() {return new UserException('offline');}, noInternetException() {return this.makeError();}, reduce():null{return null;}});
      const Hidden = () => createAction({type:Hidden, get value():any {return 1;}, reduce():any{return null;}});
      const Unknown = () => createAction({type:Unknown, get value():unknown {return 1;}, reduce():null{return null;}});
      class Existing extends KissAction<State> {reduce():any{return null;} get value():any {return 1;}}
    `;
    for (const types of [false, true]) {
      const result = lint('function-action-return-types', code, {types});
      expect(result.messages.map(message => message.messageId)).toEqual(['dependentReturn','dependentReturn','dependentReturn','unsafeReturn','unsafeReturn']);
      expect(result.messages.every(message => message.suggestions.length === 0)).toBe(true);
    }
  });

Bdd(feature)
  .scenario('Dependency diagnostics for function actions recommend shared functions instead of a base class.')
  .given('A function action that casts the store dependencies inside its reducer.')
  .when('The dependency rule checks that function definition.')
  .then('The diagnostic recommends an ordinary shared helper and does not require inheritance.')
  .run(async () => {
    const code = setup + `const Add = () => createAction({type:Add, reduce(): State {
      const deps = this.store.dependencies as {amount:number}; return {count:deps.amount};
    }});`;
    for (const types of [false, true]) {
      const result = lint('dependencies-cast-in-action', code, {types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages.map(message => message.messageId)).toEqual(['functionCast']);
      expect(result.messages[0].message).not.toContain('base action');
      expect(result.messages[0].suggestions).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('Factory return warnings follow the creator used by each factory.')
  .given('Direct and configured creators in one file, including aliases and ordinary functions.')
  .when('The linter checks missing direct returns and redundant configured returns.')
  .then('Each factory receives the correct warning and member annotations remain required.')
  .run(async () => {
    const code = setup + `
      import {createAction as direct, KissAction as Action} from 'kiss-for-react';
      import * as kiss from 'kiss-for-react/server';
      const renamed = createAction;
      const Missing = () => direct({type:Missing, reduce(): null {return null;}});
      function MissingFunction() { return kiss.createAction({type:MissingFunction, reduce(): null {return null;}}); }
      const Redundant = (): Action<State> => renamed({type:Redundant, reduce(): null {return null;}});
      const RedundantExpression = function(): KissAction<State> { return createAction({type:RedundantExpression, reduce(): null {return null;}}); };
      const Inferred = () => renamed({type:Inferred, reduce(): State {return this.state;}});
      const Explicit = (): Action<State> => direct({type:Explicit, reduce(): State {return this.state;}});
      const MissingMember = (): KissAction<State> => direct({type:MissingMember, reduce() {return null;}});
      function unrelated(): KissAction<State> { return Inferred(); }
      class Existing extends KissAction<State> { reduce() {return null;} }
    `;
    for (const types of [false, true]) {
      const result = lint('function-action-return-types', code, {types});
      expect(result.messages.map(message => message.messageId)).toEqual(['factory', 'factory', 'redundantFactory', 'redundantFactory', 'reducer']);
      expect(result.messages.every(message => message.suggestions.length === 0)).toBe(true);
      expect(result.fixed).toBe(code);
    }
  });

Bdd(feature)
  .scenario('Typed factory annotations and creator origins survive imports and re-exports.')
  .given('Configured and direct creators re-exported through application modules and an imported action type alias.')
  .when('Factories use the imported creators with inferred, annotated, or broad return types.')
  .then('Only missing direct and verified redundant configured annotations are reported.')
  .run(async () => {
    const files = {
      'infra.ts': `import {configureActions} from 'kiss-for-react'; import type {State} from './types'; export const make = configureActions<State>();`,
      'barrel.ts': `export {make as configured} from './infra'; export {createAction as direct} from 'kiss-for-react/server'; export type {KissAction as Base} from 'kiss-for-react';`,
      'types.ts': `import type {KissAction} from 'kiss-for-react'; export type State = {count:number}; export type Action = KissAction<State>;`,
    };
    const code = `
      import {configured as configuredAction, direct as directAction, Base} from './barrel';
      import * as creators from './barrel';
      import type {State, Action} from './types';
      const Inferred = () => configuredAction({type:Inferred, reduce(): State {return this.state;}});
      const Redundant = (): Action => creators.configured({type:Redundant, reduce(): State {return this.state;}});
      const Valid = (): Action => directAction({type:Valid, reduce(): State {return this.state;}});
      const Missing = () => creators.direct({type:Missing, reduce(): null {return null;}});
      const MissingAlias = () => directAction({type:MissingAlias, reduce(): null {return null;}});
      const Broad = (): Base<unknown> => directAction({type:Broad, reduce(): null {return null;}});
      const AnyState = (): Base<any> => directAction({type:AnyState, reduce(): null {return null;}});
      const AnyReturn = (): any => directAction({type:AnyReturn, reduce(): null {return null;}});
      const DifferentContract = (): Base<unknown> => configuredAction({type:DifferentContract, reduce(): null {return null;}});
    `;
    const result = lint('function-action-return-types', code, {files});
    expect(result.messages.map(message => message.messageId)).toEqual(['redundantFactory', 'factory', 'factory', 'factory', 'factory', 'factory']);
    expect(result.fixed).toBe(code);
    expect(lint('function-action-return-types', code, {files, types:false}).messages).toEqual([]);
    const valid = code.slice(0, code.indexOf('const Missing'));
    expect(lint('function-action-return-types', valid, {files}).typeErrors).toEqual([]);
  });

Bdd(feature)
  .scenario('A local alias of a factory retains its action identity.')
  .given('A factory that supplies a const alias of itself as the type member.')
  .when('The definition is checked with and without compiler information.')
  .then('The alias receives no wrong-factory diagnostic.')
  .run(async () => {
    const code = setup + `
      function Add() { const self = Add; return createAction({type:self, reduce():null{return null;}}); }
      const Named = function Implementation() {return createAction({type:Named, reduce():null{return null;}});};
      const InternalName = function Internal() {return createAction({type:Internal, reduce():null{return null;}});};
    `;
    for (const types of [false, true]) {
      const result = lint('function-action-definition', code, {types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('Required function action return annotations are warnings in the recommended preset.')
  .given('Definitions with unannotated reducers, getters, retry decisions, abort decisions, and polling factories.')
  .when('The definitions are linted with and without type information.')
  .then('Each omission is reported without a speculative fix, while ordinary helpers and setters are not reported.')
  .run(async () => {
    const code = setup + `const Add = () => createAction({ type: Add,
      helper() { return 1; },
      get value() { return 1; }, set value(value) {},
      reduce() { return null; },
      abortReduce(state) { return false; }, shouldRetry(error, attempt) { return false; },
      createPollingAction() { return Add(); },
    });`;
    for (const types of [false, true]) {
      const result = lint('function-action-return-types', code, { types });
      expect(result.messages.map(message => message.messageId)).toEqual(['getter', 'reducer', 'callback', 'callback', 'callback']);
      expect(result.messages.every(message => message.suggestions.length === 0)).toBe(true);
      expect(result.fixed).toBe(code);
    }
    expect(plugin.configs.recommended.rules?.['kiss-for-react/function-action-return-types']).toBe('warn');
    expect(lint('function-action-return-types', `import {configureActions} from 'kiss-for-react'; const make = configureActions(); const Add = () => make({type:Add, reduce() {return null;}});`, {types:false, filename:'file.js'}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Annotated definitions keep inference while classes and unrelated objects need no annotations.')
  .given('A valid function action, a class action, and unrelated functions with the same helper names.')
  .when('Return annotations are checked.')
  .then('The valid code compiles and no annotation warnings are emitted.')
  .run(async () => {
    const code = setup + `const Add = (amount: number) => createAction({ type: Add, amount,
      helper() { return this.amount; },
      get value(): number { return this.helper(); }, set value(value) { this.amount = value; },
      reduce(): State { return {count: this.state.count + this.value}; },
      abortReduce(state): boolean { return state.count < 0; },
      shouldRetry(error, attempt): boolean { return error instanceof Error && attempt < this.amount; },
      createPollingAction(): KissAction<State> { return Add(this.amount); },
    });
    class Other extends KissAction<State> { reduce() { return null; } get custom() { return 1; } }
    const unrelated = { reduce() {}, get value() { return 1; } };
    function scope() { const configureActions = () => (x: object) => x; const createAction = configureActions(); createAction({reduce() {}}); }
    `;
    for (const types of [false, true]) {
      const result = lint('function-action-return-types', code, { types });
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toEqual([]);
    }
  });

Bdd(feature)
  .scenario('Creators imported from an application configuration module retain their identity.')
  .given('Renamed and namespace imports, two separate action modules, and an external reducer.')
  .when('The typed linter follows the imported configured creator.')
  .then('The missing annotation is reported in each action and unrelated imported creators are ignored.')
  .run(async () => {
    const files = {
      'infra/createAction.ts': `import {configureActions as configure} from 'kiss-for-react'; export const make = configure<{count:number}>();`,
      'infra/namespace.ts': `import * as kiss from 'kiss-for-react'; export const make = kiss.configureActions<{count:number}>();`,
      'infra/server.ts': `import {configureActions} from 'kiss-for-react/server'; export const make = configureActions<{count:number}>();`,
      'infra/unrelated.ts': `export const make = (x: object) => x;`,
      'reducer.ts': `export function reduce() { return null; }`,
    };
    for (const module of ['createAction', 'namespace', 'server']) for (const filename of ['actions/Add.ts', 'actions/Load.ts']) {
      const code = `import {make as action} from '../infra/${module}'; import {reduce} from '../reducer'; const Add = () => action({type:Add, reduce});`;
      const result = lint('function-action-return-types', code, { filename, files });
      expect(result.typeErrors.every(error => error.includes("'Add' implicitly has return type 'any'"))).toBe(true);
      expect(result.messages.map(message => message.messageId)).toEqual(['reducer']);
      expect(lint('function-action-return-types', code, { filename, files, types: false }).messages).toEqual([]);
    }
    expect(lint('function-action-return-types', `import {make} from './infra/unrelated'; make({reduce() {return null;}});`, {files}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Reducer arrows and external functions need annotations, while asynchronous reducers can use AsyncReducer.')
  .given('Direct function expressions, arrows, an external reducer, and an annotated async reducer.')
  .when('The annotation rule checks the definition members.')
  .then('Only the three missing return annotations are reported.')
  .run(async () => {
    const result = lint('function-action-return-types', setup + `
      function reducer() { return null; }
      const A = () => createAction({type:A, reduce: () => null});
      const B = () => createAction({type:B, reduce: function() {return null;}});
      const C = () => createAction({type:C, reduce: reducer});
      const D = () => createAction({type:D, async reduce(): AsyncReducer<State> { return state => ({count:state.count+1}); }});
    `);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(message => message.messageId)).toEqual(['reducer', 'reducer', 'reducer']);
  });

Bdd(feature)
  .scenario('Action definitions reject the wrong factory and lexical this in arrow callbacks.')
  .given('A wrong type reference, an arrow callback using outer this, and a nested arrow in an ordinary method.')
  .when('The definitions are linted.')
  .then('The wrong identity and the outer receiver are reported, while the nested arrow is accepted.')
  .run(async () => {
    const result = lint('function-action-definition', setup + `
      const Other = () => createAction({type:Other, reduce(): null {return null;}});
      const Add = () => createAction({type:Other, reduce: (): State => this.state});
      const Good = () => createAction({type:Good, reduce(): State {return (() => this.state)();}});
    `, {types:false});
    expect(result.messages.map(message => message.messageId)).toEqual(['identity', 'receiver']);
  });

Bdd(feature)
  .scenario('Lifecycle and feature rules inspect the configured definition rather than its erased factory result.')
  .given('Function actions with lifecycle and feature mistakes.')
  .when('Existing rules inspect the same definitions with and without types.')
  .then('Each applicable mistake is reported on the definition.')
  .run(async () => {
    const cases = [
      ['async-after', 'reduce(): null {return null;}, async after() {}'],
      ['after-throws', 'reduce(): null {return null;}, after() {throw new Error("failed");}'],
      ['avoid-abort-dispatch', 'reduce(): null {return null;}, abortDispatch() {return true;}'],
      ['avoid-wrap-reduce', 'reduce(): null {return null;}, wrapReduce(reduce) {return reduce;}'],
      ['retry-requires-async-reduce', 'retry: {on:true}, reduce(): null {return null;}'],
      ['retry-without-non-reentrant', 'retry: {on:true}, async reduce(): Promise<null> {return null;}'],
      ['incompatible-action-features', 'debounce: 10, retry: {on:true}, async reduce(): Promise<null> {return null;}'],
      ['async-feature-in-sync-action', 'nonReentrant: true, reduce(): null {return null;}'],
      ['stale-state-after-await', 'async reduce(): AsyncReducer<State> {const old = this.state; await Promise.resolve(); return state => ({count:old.count+1});}'],
      ['prefer-state-parameter', 'async reduce(): AsyncReducer<State> {await Promise.resolve(); return state => ({count:this.state.count+1});}'],
      ['no-state-mutation', 'reduce(): null {this.state.count++; return null;}'],
      ['no-state-mutation', 'async reduce(): AsyncReducer<State> {return state => {state.count++; return state;};}'],
      ['no-state-mutation', 'reduce: async (): AsyncReducer<State> => state => {state.count++; return state;}'],
      ['missing-key-params', 'id: 1, nonReentrant: true, async reduce(): Promise<null> {return null;}'],
      ['testing-feature-in-production', 'get internetOnOffSimulation(): boolean {return false;}, reduce(): null {return null;}'],
    ];
    for (const [rule, members] of cases) for (const types of [false, true]) for (const direct of [false, true]) {
      const imports = direct ? setup.replace('const createAction = configureActions<State>();', "import {createAction} from 'kiss-for-react';") : setup;
      const result = lint(rule, imports + `const Add = ()${direct ? ': KissAction<State>' : ''} => createAction({type:Add, ${members}});`, {types});
      expect({rule, types, direct, errors: result.typeErrors}).toEqual({rule, types, direct, errors: []});
      expect({rule, types, direct, count: result.messages.length}).toEqual({rule, types, direct, count: 1});
    }
  });

Bdd(feature)
  .scenario('Dispatch, status, sequential work, and naming rules recognize function factories.')
  .given('Factories called directly, a saved instance, and a factory imported from another action module.')
  .when('The existing rules inspect each source of action instances.')
  .then('Invalid waits and repeated instances are reported, while repeated factory calls create separate actions.')
  .run(async () => {
    const base = setup + `import {Store, Poll} from 'kiss-for-react'; const store = new Store<State>({initialState:{count:0}});`;
    const cases = [
      ['dispatch-sync-async-action', `const Load = () => createAction({type:Load, async reduce():Promise<null>{return null;}}); store.dispatchSync(Load());`],
      ['dispatch-same-action-twice', `const Add = () => createAction({type:Add, reduce():null{return null;}}); const action=Add(); store.dispatch(action); store.dispatch(action); store.dispatch(Add()); store.dispatch(Add());`],
      ['wait-fail-never-matches', `const Add = () => createAction({type:Add, reduce():null{return null;}}); store.isWaiting(Add);`],
      ['dispatch-and-wait-unlimited-retries', `const Load = () => createAction({type:Load, retry:{unlimitedRetries:true}, async reduce():Promise<null>{return null;}}); store.dispatchAndWait(Load());`],
      ['sequential-deadlock', `const Load = () => createAction({type:Load, sequential:true, async reduce():Promise<null>{await this.dispatchAndWait(Load()); return null;}});`],
      ['polling-action-restarts-polling', `const Count = (poll=Poll.start) => createAction({type:Count,poll,pollInterval:100,createPollingAction():KissAction<State>{return Count();},reduce():null{return null;}});`],
      ['action-name-ends-with-action', `const Load = () => createAction({type:Load,reduce():null{return null;}});`],
      ['action-file-name-ends-with-action', `const Load = () => createAction({type:Load,reduce():null{return null;}});`],
    ];
    for (const [rule, code] of cases) for (const types of [false, true]) {
      const result = lint(rule, base + code, {types});
      expect({rule, types, errors: result.typeErrors}).toEqual({rule, types, errors: []});
      expect({rule, types, count: result.messages.length}).toEqual({rule, types, count: 1});
    }
    const files = {
      'infra.ts': `import {configureActions} from 'kiss-for-react'; export const create = configureActions<number>();`,
      'load.ts': `import {create} from './infra'; export const Load = () => create({type:Load, async reduce(): Promise<null> {return null;}});`,
    };
    const code = `import {Store} from 'kiss-for-react'; import {Load as Fetch} from './load'; const store = new Store({initialState:0}); store.dispatchSync(Fetch());`;
    expect(lint('dispatch-sync-async-action', code, {files}).messages).toHaveLength(1);
    expect(lint('dispatch-sync-async-action', code, {files, types:false}).messages).toEqual([]);
  });
