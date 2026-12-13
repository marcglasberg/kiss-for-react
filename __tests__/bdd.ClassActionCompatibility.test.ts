import {expect} from '@jest/globals';
import {Bdd, Feature, FeatureFileReporter, reporter} from 'easy-bdd-tool-jest';
import {KissAction, Store} from '../src';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import * as ts from 'typescript';

reporter(new FeatureFileReporter());
const feature = new Feature('Existing class action compatibility');

Bdd(feature)
  .scenario('Existing class declarations keep their syntax and checked types throughout the public APIs.')
  .given('An application base class, constructors, unannotated class methods and accessors, hooks, waits, and generic mocks.')
  .when('The original declaration style is checked in strict TypeScript mode.')
  .then('The declarations compile, their inferred results retain exact types, and incorrect uses remain errors.')
  .run(async () => {
    const file = resolve(__dirname, 'fixtures/class-action-compatibility.fixture.ts');
    const options: ts.CompilerOptions = {strict:true, noEmit:true, skipLibCheck:true, target:ts.ScriptTarget.ES2022,
      module:ts.ModuleKind.ESNext, moduleResolution:ts.ModuleResolutionKind.Bundler, jsx:ts.JsxEmit.ReactJSX, types:['node']};
    const program = ts.createProgram([file], options);
    expect(ts.getPreEmitDiagnostics(program).map(error => ts.flattenDiagnosticMessageText(error.messageText, '\n'))).toEqual([]);
    const checker = program.getTypeChecker(), source = program.getSourceFile(file)!;
    const nodes: ts.Node[] = [];
    const visit = (node: ts.Node) => {nodes.push(node); ts.forEachChild(node, visit);};
    visit(source);
    const types = new Map([
      ['doubled', 'number'], ['original', 'Increment'], ['originalLoad', 'Load'], ['originalGeneric', 'Increment'],
      ['wait', 'Promise<KissAction<State, unknown, unknown, unknown>>'], ['nullableWait', 'Promise<KissAction<State, unknown, unknown, unknown> | null>'],
      ['ownWait', 'Promise<KissAction<State, unknown, unknown, unknown>>'], ['ownNullableWait', 'Promise<KissAction<State, unknown, unknown, unknown> | null>'],
      ['status', 'boolean'],
    ]);
    for (const [name, expected] of types) {
      const node = nodes.find(value => ts.isIdentifier(value) && value.text === name);
      expect(node).toBeDefined();
      if (!node) throw new Error('Missing class compatibility probe: ' + name);
      expect({name, type:checker.typeToString(checker.getTypeAtLocation(node))}).toEqual({name, type:expected});
    }
    const original = readFileSync(file, 'utf8');
    const host = ts.createCompilerHost(options), read = host.readFile;
    host.readFile = name => resolve(name) === file ? original.replace(/@ts-expect-error/g, 'Expected error') : read(name);
    const negative = ts.getPreEmitDiagnostics(ts.createProgram([file], options, host));
    const expectedLines = original.split('\n').flatMap((line, index) => line.includes('@ts-expect-error') ? [index + 2] : []);
    expect(negative).toHaveLength(expectedLines.length);
    const actualLines = negative.map(error => {
      if (!error.file || error.start === undefined) throw new Error('Expected a diagnostic at a marked class use.');
      return error.file.getLineAndCharacterOfPosition(error.start).line + 1;
    });
    expect(actualLines).toEqual(expectedLines);
  });

Bdd(feature)
  .scenario('Bound class constructors retain their existing waiting, Suspense, and cancellation behavior.')
  .given('A normal KissAction subclass with a bound constructor and a pending reducer.')
  .when('The bound constructor is used in status, Suspense, and cancellation calls.')
  .then('The original class instance is matched without running the constructor during a query.')
  .run(async () => {
    let constructions = 0;
    let release!: () => void;
    const gate = new Promise<void>(resolve => {release = resolve;});
    class Load extends KissAction<number> {
      constructor(readonly amount: number) {super(); constructions++;}
      async reduce() {await gate; return (state: number) => state + this.amount;}
    }
    const BoundLoad = Load.bind(null, 3);
    const store = new Store({initialState:0, logger:()=>{}});
    expect(store.isWaiting(BoundLoad)).toBe(false);
    expect(store._suspenseValue(BoundLoad, undefined)).toBeNull();
    expect(constructions).toBe(0);
    const action = new BoundLoad();
    const completed = store.dispatchAndWait(action);
    expect(action).toBeInstanceOf(Load);
    expect(store.isWaiting(Load)).toBe(true);
    expect(store.isWaiting(BoundLoad)).toBe(true);
    // Exact-constructor waits remain different from subclass-aware status queries.
    expect(await store.waitActionType(BoundLoad, {completeImmediately:true})).toBeNull();
    const suspended = store._suspenseValue(BoundLoad, undefined);
    expect(suspended).toBeInstanceOf(Promise);
    expect(store._suspenseValue(BoundLoad, undefined)).toBe(suspended);
    store.abort([BoundLoad]);
    release();
    await completed;
    await suspended;
    expect(action.isAborted).toBe(true);
    expect(store.state).toBe(0);
    expect(constructions).toBe(1);
    expect(store.isWaiting(BoundLoad)).toBe(false);
    await store.shutdown();
  });
