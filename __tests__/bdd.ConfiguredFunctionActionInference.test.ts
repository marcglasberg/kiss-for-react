import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as ts from 'typescript';
import {returnCallbacks} from './fixtures/function-action-inference/return-callbacks.fixture';

reporter(new FeatureFileReporter());
const feature = new Feature('Function actions with an application state type');
const directory = resolve(__dirname, 'fixtures/function-action-inference');
const normalize = (path: string) => path.replace(/\\/g, '/');
const actionPath = normalize(resolve(directory, 'configured-actions.fixture.ts'));
const actions = readFileSync(actionPath, 'utf8');
const configuredImport = "import { configureActions, type AsyncReducer, type KissAction } from '../../../src';";

function directActions(source: string) {
  return source.replace(
    configuredImport,
    "import { createAction, type AsyncReducer, type KissAction } from '../../../src';",
  ).replace('export const createAction = configureActions<State>();', '')
    .replace(/(export const \w+ = \([^\n]*\)) => createAction\(/g, '$1: KissAction<State> => createAction(');
}

function compile(source = actions, overrides = new Map<string, string>(), emit = false) {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: !emit,
    declaration: emit,
    emitDeclarationOnly: emit,
    stripInternal: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    types: ['node'],
  };
  const files = new Map(overrides);
  files.set(actionPath, source);
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile;
  const fileExists = host.fileExists;
  host.readFile = name => files.get(normalize(name)) ?? readFile(name);
  host.fileExists = name => files.has(normalize(name)) || fileExists(name);
  const directoryExists = host.directoryExists;
  host.directoryExists = name => [...files.keys()].some(file => file.startsWith(normalize(name) + '/'))
    || (directoryExists?.(name) ?? false);
  const program = ts.createProgram([actionPath], options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program).map(diagnostic => ({
    code: diagnostic.code,
    message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
    file: diagnostic.file && normalize(diagnostic.file.fileName),
    line: diagnostic.file && diagnostic.start !== undefined
      ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1
      : undefined,
  }));
  const sourceFile = program.getSourceFile(actionPath)!;
  const checker = program.getTypeChecker();
  const nodes: ts.Node[] = [];
  function visit(node: ts.Node) {
    nodes.push(node);
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  function typeOf(text: string) {
    const node = nodes.find(node => node.getText(sourceFile) === text);
    if (!node) throw new Error(`Missing probe expression: ${text}`);
    return checker.typeToString(checker.getTypeAtLocation(node));
  }

  return { program, diagnostics, checker, nodes, sourceFile, typeOf };
}

// Compile the invalid program twice. Expected-error directives first verify that
// every marked misuse is rejected. Removing the directives then verifies that
// the actual errors occur at exactly those statements, without unrelated errors.
function expectRejected(input: string) {
  for (const source of [input, directActions(input)]) {
    expect(compile(source).diagnostics).toEqual([]);
    const expectedLines = source.split('\n').flatMap((line, index) =>
      line.includes('@ts-expect-error') ? [index + 2] : []);
    expect(expectedLines.length).toBeGreaterThan(0);
    const diagnostics = compile(source.replace(/@ts-expect-error/g, 'Expected error')).diagnostics;
    expect(new Set(diagnostics.map(diagnostic => diagnostic.file))).toEqual(new Set([actionPath]));
    expect(new Set(diagnostics.map(diagnostic => diagnostic.line))).toEqual(new Set(expectedLines));
    expect(diagnostics.every(diagnostic => ![7006, 7023, 2578].includes(diagnostic.code))).toBe(true);
  }
}

Bdd(feature)
  .scenario('Other overridden callbacks need a return annotation when their result depends on custom members.')
  .given('The public API fixture with one additional callback returning a custom member.')
  .when('Each callback is compiled independently with and without its return annotation.')
  .then('The unannotated callback exposes the inference cycle and the annotated callback preserves exact member types.')
  .run(async () => {
    for (const {name, args, result, body} of returnCallbacks) {
      const source = actions.replace('type: Increment,', `type: Increment, ${name}(${args}) {${body}},`);
      const invalid = compile(source);
      expect({name, codes: [...new Set(invalid.diagnostics.map(error => error.code))]}).toEqual({
        name, codes: expect.arrayContaining([7023, 2339]),
      });
      const valid = compile(source.replace(`${name}(${args})`, `${name}(${args}): ${result}`));
      expect({name, diagnostics: valid.diagnostics}).toEqual({name, diagnostics: []});
      expect(valid.typeOf('this.meuMetodo')).toBe('(multiplier?: number) => number');
      expect(valid.typeOf('this.userId')).toBe('string');
    }
    const helpers = actions
      .replace("export type State =", "import {UserException} from '../../../src/UserException';\nexport type State =")
      .replace('type: Increment,', 'type: Increment, prepare() {return Promise.resolve();}, makeError() {return new UserException(this.description());},');
    const delegated = [
      {name:'before', signature:'before()', result:'Promise<void>', source: helpers.replace(/async before\(\) \{[\s\S]*?\n {2}\},/, 'before() {return this.prepare();},')},
      {name:'wrapError', signature:'wrapError(error)', result:'UserException', source: helpers.replace(/wrapError\(error\) \{[\s\S]*?\n {2}\},/, 'wrapError(error) {return this.makeError();},')},
      {name:'noInternetException', signature:'noInternetException()', result:'UserException', source: helpers.replace('type: Increment,', 'type: Increment, noInternetException() {return this.makeError();},')},
    ];
    for (const {name, signature, result, source} of delegated) {
      expect({name, codes: [...new Set(compile(source).diagnostics.map(error => error.code))]}).toEqual({name, codes:expect.arrayContaining([7023,2339])});
      const valid = compile(source.replace(signature, `${signature}: ${result}`));
      expect({name, diagnostics:valid.diagnostics}).toEqual({name, diagnostics:[]});
      expect(valid.typeOf('this.description')).toBe('() => string');
    }
  });

Bdd(feature)
  .scenario('Direct and configured creators preserve the same checked members and callback arguments.')
  .given('The public API fixture using each creator, including self references and custom helpers.')
  .when('The compiler inspects receivers, members, parameters, and emitted declarations.')
  .then('Both forms retain exact types and removing a configured factory annotation preserves inference.')
  .run(async () => {
    const annotated = actions.replace(/(export const \w+ = \([^\n]*\)) => createAction\(/g, '$1: KissAction<State> => createAction(');
    for (const source of [actions, annotated, directActions(actions)]) {
      const result = compile(source, new Map(), true);
      expect(result.diagnostics).toEqual([]);
      expect(result.typeOf('this.meuMetodo')).toBe('(multiplier?: number) => number');
      expect(result.typeOf('this.description')).toBe('() => string');
      expect(result.typeOf('this.doubled')).toBe('number');
      expect(result.typeOf('this.quantity')).toBe('number');
      expect(result.typeOf('this.userId')).toBe('string');
      expect(result.typeOf('this.amount')).toBe('number');
      expect(result.typeOf('Increment')).toBe('(userId: string, amount?: number) => KissAction<State, unknown, unknown, unknown>');
      expect(result.typeOf('Sum')).toBe('(...amounts: number[]) => KissAction<State, unknown, unknown, unknown>');
      const receivers = result.nodes.filter(node => node.kind === ts.SyntaxKind.ThisKeyword);
      expect(receivers.length).toBeGreaterThan(20);
      for (const receiver of receivers) expect(result.checker.getTypeAtLocation(receiver).flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)).toBe(0);
      const parameters = result.nodes.filter(ts.isParameter).map(parameter => ({
        name: parameter.name.getText(result.sourceFile),
        parent: parameter.parent.getText(result.sourceFile).split('\n')[0],
        type: result.checker.typeToString(result.checker.getTypeAtLocation(parameter)),
      }));
      expect(parameters).toEqual(expect.arrayContaining([
        expect.objectContaining({name:'state', parent:'abortReduce(state): boolean {', type:'State'}),
        expect.objectContaining({name:'error', parent:'shouldRetry(error, attempt): boolean {', type:'unknown'}),
        expect.objectContaining({name:'attempt', type:'number'}),
        expect.objectContaining({name:'reduce', type:'() => ReduxReducer<State>'}),
        expect.objectContaining({name:'value', parent:'set quantity(value) {', type:'number'}),
        expect.objectContaining({name:'state', parent:'state => ({ count: state.count + this.meuMetodo() })', type:'State'}),
      ]));
      const output = new Map<string, string>();
      result.program.emit(undefined, (name, content) => output.set(normalize(name), content));
      const definition = [...output].find(([name]) => name.endsWith('/src/createAction.d.ts'))?.[1];
      expect(definition).toContain('function configureActions<St, Deps = unknown, Env = unknown, Config = unknown>()');
      expect(definition).toContain('function createAction<St, Members, Deps = unknown, Env = unknown, Config = unknown>');
      expect(definition).toContain('ThisType<Members & ActionTools<St, Deps, Env, Config>>');
    }
  });

Bdd(feature)
  .scenario('Action type references preserve mixed readonly arrays, mock instances, and reserved names.')
  .given('Factories and classes used through the actual package exports.')
  .when('The compiler inspects mock parameters and rejects protected tool replacements.')
  .then('Class constructor data remains inferred, factory callbacks receive KissAction, and reserved definitions fail.')
  .run(async () => {
    const source = actions + `
      import { Store, KissAction as Base } from '../../../src';
      class Existing extends Base<State> {
        constructor(readonly name: string) { super(); }
        reduce() { return null; }
      }
      abstract class Abstract extends Base<State> {}
      const store = new Store<State>({ initialState: {count: 0} });
      const types: readonly [typeof Increment, typeof Existing] = [Increment, Existing];
      store.isWaiting(types); store.abort(Abstract); store.isWaiting(Abstract);
      store.isFailed(types); store.exceptionFor(types); store.clearExceptionFor(types);
      store.waitAllActionTypes(types); store.waitAnyActionTypeFinishes(types);
      store.mocks.add(Existing, classInstance => { classInstance.name.toUpperCase(); return Increment(classInstance.name); });
      store.mocks.add(Increment, functionInstance => { functionInstance.status.isCompleted; return new Existing('x'); });
      store.mocks.get(Increment); store.mocks.remove(Increment);
    `;
    const result = compile(source);
    expect(result.diagnostics).toEqual([]);
    expect(result.typeOf('classInstance')).toBe('Existing');
    expect(result.typeOf('functionInstance')).toBe('KissAction<State, unknown, unknown, unknown>');
    for (const name of ['state', 'dispatch', 'initialState', 'deps', 'env', 'config', '_store', '_injectStore']) {
      const invalid = compile(source + `
        createAction({type: Increment, reduce(): State {return {count:0};}, ${name}: 1});
      `);
      expect(invalid.diagnostics.length).toBeGreaterThan(0);
      expect(new Set(invalid.diagnostics.map(error => error.code))).toEqual(new Set([name.startsWith('_') ? 2345 : 2322]));
      expect(new Set(invalid.diagnostics.map(error => error.line))).toEqual(new Set([source.split('\n').length + 1]));
    }
  });

Bdd(feature)
  .scenario('Callback return annotations preserve custom members.')
  .given('Configured actions with custom members and lifecycle callbacks.')
  .when('Each additional callback return annotation is removed separately, while reducers and getters remain annotated.')
  .then('The positive control is fully typed and the three circular callbacks produce compiler errors.')
  .and('The reducer wrapper continues to infer its return without an annotation.')
  .run(async () => {
    const valid = compile(actions);
    expect(valid.diagnostics).toEqual([]);
    expect(valid.typeOf('this.meuMetodo')).toBe('(multiplier?: number) => number');
    expect(valid.typeOf('this.amount')).toBe('number');
    expect(valid.typeOf('this.quantity')).toBe('number');
    expect(valid.typeOf('Increment')).toBe('(userId: string, amount?: number) => KissAction<State, unknown, unknown, unknown>');
    for (const annotation of [
      'abortReduce(state): boolean',
      'shouldRetry(error, attempt): boolean',
      'createPollingAction(): KissAction<State>',
    ]) {
      const source = actions.replace(annotation, annotation.slice(0, annotation.indexOf('):') + 1));
      const result = compile(source);
      expect(result.diagnostics).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: 7023, message: expect.stringContaining("'Increment'") }),
        expect.objectContaining({ code: 2339, message: expect.stringContaining("'meuMetodo'") }),
      ]));
    }
    expect(compile(actions.replace(
      "wrapReduce(reduce): ReturnType<KissAction<State>['wrapReduce']>", 'wrapReduce(reduce)',
    )).diagnostics).toEqual([]);
  });

Bdd(feature)
  .scenario('One configured state type supports typed custom members when lifecycle and getter return types are annotated.')
  .given('One createAction function shared by factories with required, optional, default, and rest arguments.')
  .and('Custom fields, helper methods, accessors, and factory self-references in those actions.')
  .when('The actions are compiled in strict mode and their inferred member types are inspected.')
  .then('Fields, helper return values, accessors, and factory results retain their exact types.')
  .and('No contextual action receiver is untyped.')
  .run(async () => {
    const result = compile();
    expect(result.diagnostics).toEqual([]);
    expect(result.typeOf('this.userId')).toBe('string');
    expect(result.typeOf('this.amount')).toBe('number');
    expect(result.typeOf('this.meuMetodo')).toBe('(multiplier?: number) => number');
    expect(result.typeOf('this.description')).toBe('() => string');
    expect(result.typeOf('this.doubled')).toBe('number');
    expect(result.typeOf('this.quantity')).toBe('number');
    expect(result.typeOf("this.prop<number>('cached')")).toBe('number | undefined');
    expect(result.typeOf('this.values')).toBe('number[]');
    expect(result.typeOf('this.total()')).toBe('number');
    expect(result.typeOf('Increment')).toBe('(userId: string, amount?: number) => KissAction<State, unknown, unknown, unknown>');
    expect(result.typeOf('Sum')).toBe('(...amounts: number[]) => KissAction<State, unknown, unknown, unknown>');
    expect(result.typeOf('completed')).toBe('boolean');

    const receivers = result.nodes.filter(node => node.kind === ts.SyntaxKind.ThisKeyword);
    expect(receivers.length).toBeGreaterThan(20);
    for (const receiver of receivers) {
      expect(result.checker.getTypeAtLocation(receiver).flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)).toBe(0);
    }
  });

Bdd(feature)
  .scenario('Callback arguments retain their existing action types without argument annotations.')
  .given('State callbacks, retry callbacks, reducer wrappers, an accessor setter, and nested arrow callbacks.')
  .when('The compiler infers each parameter type from the configured action definition.')
  .then('State, retry errors, attempt numbers, reducer functions, and custom array elements have exact types.')
  .run(async () => {
    const result = compile();
    expect(result.diagnostics).toEqual([]);
    const parameters = result.nodes.filter(ts.isParameter);
    const parameterTypes = parameters.map(parameter => ({
      name: parameter.name.getText(result.sourceFile),
      parent: parameter.parent.getText(result.sourceFile).split('\n')[0],
      type: result.checker.typeToString(result.checker.getTypeAtLocation(parameter)),
      annotated: parameter.type !== undefined,
    }));
    expect(parameterTypes).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'state', parent: 'abortReduce(state): boolean {', type: 'State', annotated: false }),
      expect.objectContaining({ name: 'error', parent: 'shouldRetry(error, attempt): boolean {', type: 'unknown', annotated: false }),
      expect.objectContaining({ name: 'attempt', type: 'number', annotated: false }),
      expect.objectContaining({ name: 'reduce', type: '() => ReduxReducer<State>', annotated: false }),
      expect.objectContaining({ name: 'value', parent: 'set quantity(value) {', type: 'number', annotated: false }),
      expect.objectContaining({ name: 'state', parent: 'state => ({ count: state.count + this.meuMetodo() })', type: 'State', annotated: false }),
      expect.objectContaining({ name: 'value', parent: 'value => this.meuMetodo(value)', type: 'number', annotated: false }),
    ]));
    // Function actions keep the same wrapError parameter type as class actions.
    expect(parameterTypes).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'error', parent: 'wrapError(error) {', type: 'any', annotated: false }),
    ]));
  });

Bdd(feature)
  .scenario('Incorrect custom-member uses and factory arguments are rejected at their use sites.')
  .given('The valid configured actions with incorrect assignments, calls, and protected-member accesses added.')
  .when('The compiler checks the program with and without expected-error directives.')
  .then('Each incorrect use produces an error and the valid surrounding program produces no errors.')
  .run(async () => {
    const source = actions
      .replace('reduce(): State {', `reduce(): State {
        // @ts-expect-error Custom fields retain their string type.
        this.userId = 42;
        // @ts-expect-error Custom fields retain their number type.
        this.amount = 'wrong';
        // @ts-expect-error A helper argument retains its number type.
        this.meuMetodo('wrong');
        // @ts-expect-error The helper return type is inferred as number.
        const wrongNumber: string = this.meuMetodo();
        // @ts-expect-error A helper that calls another helper returns string.
        const wrongDescription: number = this.description();
        // @ts-expect-error Custom getter-only properties are read-only.
        this.doubled = 3;
        // @ts-expect-error A setter retains the type inferred from its getter.
        this.quantity = 'wrong';
        // @ts-expect-error Unknown members are not accepted.
        this.missingMethod();
        // @ts-expect-error State property types are preserved.
        this.state.count = 'wrong';
        // @ts-expect-error The state getter is read-only.
        this.state = { count: 1 };
        // @ts-expect-error Private action internals are not available.
        this._store;
        // @ts-expect-error Generic action tools keep their return types.
        const wrongProp: number = this.prop<string>('name');
      `)
      .replace('abortReduce(state): boolean {', `abortReduce(state): boolean {
        // @ts-expect-error The callback state field is a number.
        const wrongState: string = state.count;
      `)
      .replace('shouldRetry(error, attempt): boolean {', `shouldRetry(error, attempt): boolean {
        // @ts-expect-error Retry errors require narrowing.
        error.message;
        // @ts-expect-error Retry attempts are numbers.
        const wrongAttempt: string = attempt;
      `)
      .replace("wrapReduce(reduce): ReturnType<KissAction<State>['wrapReduce']> {", `wrapReduce(reduce): ReturnType<KissAction<State>['wrapReduce']> {
        // @ts-expect-error The wrapped reducer takes no arguments.
        reduce(1);
      `)
      .replace('return state => ({ count: state.count + this.meuMetodo() });', `return state => {
        // @ts-expect-error The asynchronous update callback receives State.
        const wrongAsyncState: string = state.count;
        return { count: state.count + this.meuMetodo() };
      };`) + `
      // @ts-expect-error Required factory parameters stay required.
      Increment();
      // @ts-expect-error Default factory parameters keep their type.
      Increment('Ada', 'wrong');
      // @ts-expect-error Optional factory arguments keep their property types.
      Load('Ada', { amount: 'wrong' });
      // @ts-expect-error Rest factory arguments keep their element type.
      Sum(1, 'wrong');
      // @ts-expect-error Returned action lifecycle methods stay protected.
      action.reduce();
    `;
    expectRejected(source);
  });

Bdd(feature)
  .scenario('Invalid definitions and lifecycle signatures are rejected.')
  .given('A configured createAction and definitions with invalid required members, callbacks, or feature settings.')
  .when('Each invalid definition is checked against the existing KissAction signatures.')
  .then('Missing members, invalid returns, incorrect callback arguments, and invalid feature values produce errors.')
  .run(async () => {
    expectRejected(actions + `
      // @ts-expect-error The factory reference is required.
      createAction({ reduce() { return null; } });
      // @ts-expect-error The reducer is required.
      createAction({ type: Increment });
      // @ts-expect-error The factory must return the configured action type.
      createAction({ type: () => ({ count: 1 }), reduce() { return null; } });
      // @ts-expect-error The reducer must be callable.
      createAction({ type: Increment, reduce: 1 });
      // @ts-expect-error The reducer must return a value.
      createAction({ type: Increment, reduce() {} });
      // @ts-expect-error Undefined is not a reducer result.
      createAction({ type: Increment, reduce() { return undefined; } });
      // @ts-expect-error State field types are checked.
      createAction({ type: Increment, reduce() { return { count: 'wrong' }; } });
      // @ts-expect-error A reducer cannot require an argument.
      createAction({ type: Increment, reduce(value: number) { return { count: value }; } });
      // @ts-expect-error Async reducers return update callbacks or null, not state objects.
      createAction({ type: Increment, async reduce() { return { count: 1 }; } });
      // @ts-expect-error An async reducer must return a value.
      createAction({ type: Increment, async reduce() {} });
      // @ts-expect-error Async state updates must have the configured state type.
      createAction({ type: Increment, async reduce() { return () => ({ count: 'wrong' }); } });
      // @ts-expect-error Error wrapping cannot return undefined.
      createAction({ type: Increment, reduce() { return null; }, wrapError() {} });
      // @ts-expect-error Retry callbacks must return a boolean.
      createAction({ type: Increment, reduce() { return null; }, shouldRetry() { return 'wrong'; } });
      // @ts-expect-error State callback argument types cannot be replaced.
      createAction({ type: Increment, reduce() { return null; }, abortReduce(state: string) { return state.length > 0; } });
      // @ts-expect-error Before cannot return a string.
      createAction({ type: Increment, reduce() { return null; }, before() { return 'wrong'; } });
      // @ts-expect-error Polling action creation must return an action.
      createAction({ type: Increment, reduce() { return null; }, createPollingAction() { return 1; } });
      // @ts-expect-error Feature settings keep the existing property types.
      createAction({ type: Increment, reduce() { return null; }, pollInterval: 'wrong' });
      // @ts-expect-error Retry settings keep the existing property types.
      createAction({ type: Increment, reduce() { return null; }, retry: { maxRetries: 'wrong' } });
    `);
  });

Bdd(feature)
  .scenario('Generic tools and wait overloads keep their exact return types.')
  .given('A custom helper that uses generic store props, dispatch conditions, and both wait overloads.')
  .when('The helper is compiled and the types of its calls are inspected.')
  .then('The wait without a timeout handler is non-nullable and the wait with a handler is nullable.')
  .run(async () => {
    const source = actions.replace('reduce(): State {', `reduce(): State {
      const nonNullableWait = this.waitAnyActionTypeFinishes([]);
      const nullableWait = this.waitAnyActionTypeFinishes([], { onTimeout() {} });
      this.dispatchWhen(Increment(this.userId), state => state.count > 0, { timeoutMillis: 1000 });
      // @ts-expect-error Timeout handlers allow a null result.
      const wrongWait: Promise<KissAction<State>> = nullableWait;
    `);
    const result = compile(source);
    expect(result.diagnostics).toEqual([]);
    expect(result.typeOf('nonNullableWait')).toBe('Promise<KissAction<State, unknown, unknown, unknown>>');
    expect(result.typeOf('nullableWait')).toBe('Promise<KissAction<State, unknown, unknown, unknown> | null>');
    expectRejected(source);
  });

Bdd(feature)
  .scenario('Unannotated custom getters can silently lose their types even when strict compilation succeeds.')
  .given('The configured actions with return annotations removed only from custom getters.')
  .when('The compiler checks the getter types and an incorrect setter assignment.')
  .then('Compilation succeeds but the getter and setter use an untyped value and the incorrect assignment is accepted.')
  .run(async () => {
    const source = actions
      .replace('get doubled(): number', 'get doubled()')
      .replace('get quantity(): number', 'get quantity()')
      .replace('reduce(): State {', `reduce(): State {
        this.quantity = 'wrong';
        const incorrectlyAccepted: string = this.doubled;
      `);
    const result = compile(source);
    expect(result.diagnostics).toEqual([]);
    expect(result.typeOf('this.doubled')).toBe('any');
    expect(result.typeOf('this.quantity')).toBe('any');
    const setter = result.nodes.find(ts.isSetAccessorDeclaration);
    expect(setter).toBeDefined();
    if (!setter) throw new Error('The quantity setter was not found.');
    expect(result.checker.getTypeAtLocation(setter.parameters[0]).flags & ts.TypeFlags.Any).not.toBe(0);
  });

Bdd(feature)
  .scenario('Missing lifecycle return annotations cause circular inference and missing-member errors.')
  .given('The configured actions that compile with return annotations and inferred custom helper types.')
  .when('The annotations on reduce and other lifecycle methods are removed.')
  .then('The compiler reports missing custom members and circular factory return inference.')
  .run(async () => {
    const source = actions
      .replace(/reduce\(\): State/g, 'reduce()')
      .replace('async reduce(): AsyncReducer<State>', 'async reduce()')
      .replace('get scopeKey(): string', 'get scopeKey()')
      .replace('abortReduce(state): boolean', 'abortReduce(state)')
      .replace('shouldRetry(error, attempt): boolean', 'shouldRetry(error, attempt)')
      .replace("wrapReduce(reduce): ReturnType<KissAction<State>['wrapReduce']>", 'wrapReduce(reduce)')
      .replace('createPollingAction(): KissAction<State>', 'createPollingAction()');
    const result = compile(source);
    expect(result.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 7023, message: expect.stringContaining("'Increment'") }),
      expect.objectContaining({ code: 2339, message: expect.stringContaining("'meuMetodo'") }),
    ]));
    expect(result.diagnostics.every(diagnostic => [2339, 2353, 7006, 7023].includes(diagnostic.code))).toBe(true);
  });

Bdd(feature)
  .scenario('A configured action needs a reducer return annotation to infer a custom helper.')
  .given('An application-configured factory with one number field, one inferred helper, and a reducer.')
  .when('The action is compiled before and after annotating only the reducer return type.')
  .then('The unannotated reducer fails, while the annotated reducer preserves the inferred helper and factory types.')
  .run(async () => {
    const source = `
      import { configureActions } from '../../../src';
      type State = { count: number };
      const createAction = configureActions<State>();
      const Increment = (amount: number) => createAction({
        type: Increment,
        amount,
        meuMetodo() { return this.state.count + this.amount; },
        reduce() { return { count: this.meuMetodo() }; },
      });
    `;
    const unannotated = compile(source);
    expect(unannotated.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 2339, message: expect.stringContaining("'meuMetodo'") }),
    ]));
    expect(unannotated.diagnostics.every(diagnostic => [2339, 2353, 7023].includes(diagnostic.code))).toBe(true);
    const annotated = compile(source.replace('reduce() {', 'reduce(): State {'));
    expect(annotated.diagnostics).toEqual([]);
    expect(annotated.typeOf('this.meuMetodo')).toBe('() => number');
    expect(annotated.typeOf('Increment')).toBe('(amount: number) => KissAction<State, unknown, unknown, unknown>');
  });

Bdd(feature)
  .scenario('The synchronous after contract needs lint enforcement for async methods.')
  .given('An action with an async after method assigned to the existing void-returning callback type.')
  .when('The action is checked by TypeScript in strict mode.')
  .then('TypeScript accepts the async method, so compilation alone does not enforce synchronous after methods.')
  .run(async () => {
    const source = actions + `
      createAction({ type: Increment, reduce() { return null; }, async after() { await Promise.resolve(); } });
    `;
    expect(compile(source).diagnostics).toEqual([]);
  });

Bdd(feature)
  .scenario('Both creators preserve custom-member and callback types in emitted package declarations.')
  .given('The public package declarations emitted with stripInternal enabled.')
  .when('Configured and direct actions are compiled against those declarations.')
  .then('Custom-member inference and callback parameter types remain unchanged.')
  .run(async () => {
    const result = compile(actions, new Map(), true);
    expect(result.diagnostics).toEqual([]);
    const output = new Map<string, string>();
    const sourceDirectory = normalize(resolve(__dirname, '../src')) + '/';
    const publishedDirectory = normalize(resolve(directory, 'published')) + '/';
    const emitted = result.program.emit(undefined, (name, content) => {
      const path = normalize(name);
      if (path.startsWith(sourceDirectory) && path.endsWith('.d.ts')) {
        output.set(publishedDirectory + path.slice(sourceDirectory.length), content);
      }
    });
    expect(emitted.emitSkipped).toBe(false);
    expect(emitted.diagnostics).toEqual([]);
    const declaration = output.get(publishedDirectory + 'createAction.d.ts');
    expect(declaration).toContain('ThisType<Members & ActionTools<St, Deps, Env, Config>>');
    expect(declaration).toContain("KissAction<St>['shouldRetry']");
    expect(output.has(publishedDirectory + 'index.d.ts')).toBe(true);
    for (const source of [actions, directActions(actions)]) {
      const consumer = compile(source.replace("'../../../src'", "'./published'"), output);
      expect(consumer.diagnostics).toEqual([]);
      expect(consumer.program.getSourceFiles().some(file =>
        normalize(file.fileName).startsWith(sourceDirectory))).toBe(false);
      expect(consumer.typeOf('this.meuMetodo')).toBe('(multiplier?: number) => number');
      expect(consumer.typeOf('this.description')).toBe('() => string');
      expect(consumer.typeOf('this.doubled')).toBe('number');
      const retryError = consumer.nodes.filter(ts.isParameter).find(parameter =>
        ts.isMethodDeclaration(parameter.parent)
        && parameter.parent.name.getText(consumer.sourceFile) === 'shouldRetry'
        && parameter.name.getText(consumer.sourceFile) === 'error');
      if (!retryError) throw new Error('The retry error parameter was not found in the consumer.');
      expect(consumer.checker.typeToString(consumer.checker.getTypeAtLocation(retryError))).toBe('unknown');
    }
  });
