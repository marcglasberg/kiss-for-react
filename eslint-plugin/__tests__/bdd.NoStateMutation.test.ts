import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { lint } from '../testing/lint';
import rule from '../src/rules/noStateMutation';

reporter(new FeatureFileReporter());

const feature = new Feature('Lint: no-state-mutation');

const state = `class Item { constructor(readonly text: string, public done = false) {} }

class State {
  constructor(
    public items: Item[] = [],
    public count = 0,
    readonly tags: Set<string> = new Set(),
    readonly byId: Map<string, Item> = new Map(),
  ) {}
  add(n: number) { return new State(this.items, this.count + n, this.tags, this.byId); }
  set(count: number) { return new State(this.items, count, this.tags, this.byId); }
}
`;

const ASSIGNMENT = 'This changes the state in place. Kiss compares states by identity, so the components don\'t re-render, ' +
  'and the change isn\'t persisted. Create a new state instead.';

Bdd(feature)
  .scenario('A state method can change temporary values returned by its getters.')
  .given('A class stores a list and exposes a new list and a new object through getters.')
  .when('A method edits the temporary values and the stored list.')
  .then('Only the change to the stored list is reported, with or without type information.')
  .example(val('Types', true))
  .example(val('Types', false))
  .run(async (ctx) => {
    const code = `import { stateClass } from 'kiss-for-react';
@stateClass class State {
  readonly items = [1, 2];
  get copy() { return [...this.items]; }
  get draft() { return {count: this.items.length}; }
  update() {
    this.copy.sort();
    this['draft'].count++;
    Object.assign(this.draft, {count: 0});
    this.items.push(3);
  }
}`;
    const result = lint(rule, code, {types: ctx.example.val('Types') as boolean});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual(['this.items.push']);
  });

Bdd(feature)
  .scenario('Ambiguous method calls are allowed when the receiver could be a temporary or a custom object.')
  .given('A state class has a private getter, an unknown list implementation and a stored date.')
  .when('A method edits a temporary date, calls sort on the list and changes the saved date.')
  .then('Only the write to the stored date is reported with type information.')
  .run(async () => {
    const code = `import { stateClass } from 'kiss-for-react';
@stateClass class State {
  readonly saved = new Date();
  readonly list: any;
  get #draft() { return new Date(this.saved.getTime()); }
  update() {
    this.#draft.setTime(0);
    this.list.sort();
    this.saved.setTime(0);
  }
}`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual(['this.saved.setTime']);
  });

Bdd(feature)
  .scenario('A getter in another file can return a temporary date.')
  .given('A state has a stored date and a getter that can return a copy.')
  .when('A reducer and a selector change dates, directly and through local variables.')
  .then('Only changes to the stored date are reported.')
  .run(async () => {
    const files = {'dates.ts': `export class Dates {
  readonly saved = new Date();
  get copy() { return new Date(this.saved.getTime()); }
  get maybeCopy() { return Math.random() ? this.saved : this.copy; }
}`};
    const code = `import { KissAction, useSelect } from 'kiss-for-react';
import { Dates } from './dates';
class Change extends KissAction<Dates> {
  reduce() {
    this.state.copy.setTime(0);
    const alias = this.initialState.maybeCopy;
    alias.setFullYear(2026);
    const { copy: draft, saved } = this.state;
    draft.setDate(2);
    saved.setDate(3);
    return null;
  }
}
useSelect(({copy, saved}: Dates) => {
  copy.setUTCHours(0);
  return saved.setUTCHours(0);
});`;
    const result = lint(rule, code, {files});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual(['saved.setDate', 'saved.setUTCHours']);
  });

Bdd(feature)
  .scenario('Destructuring can create local copies and fallback values.')
  .given('A state has a list, a counter and an optional date.')
  .when('A state method changes rest copies, a fallback date and a stored element.')
  .then('Only the change to the stored element is reported.')
  .run(async () => {
    const code = `import { stateClass } from 'kiss-for-react';
@stateClass class State {
  count = 0;
  readonly items = [{count: 1}];
  readonly date?: Date;
  update() {
    const { items, date = new Date(), ...copy } = this;
    const [first, ...tail] = items;
    tail.reverse();
    copy.count++;
    date.setTime(0);
    first.count++;
  }
}`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual(['first.count++']);
  });

Bdd(feature)
  .scenario('Unrelated callbacks and fresh iteration results can be modified.')
  .given('An application has its own waitCondition and a state map.')
  .when('Code changes a temporary callback argument, a map entry pair and a stored value.')
  .then('Only the change to the stored value is reported.')
  .run(async () => {
    const code = `import { stateClass } from 'kiss-for-react';
function waitCondition(check: (value: Date) => number) { return check(new Date()); }
waitCondition(value => value.setTime(0));
@stateClass class State {
  readonly dates = new Map<string, Date>();
  update() {
    for (const pair of this.dates) pair[1] = new Date();
    for (const [, date] of this.dates) date.setTime(0);
  }
}`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual(['date.setTime']);
  });

Bdd(feature)
  .scenario('Changing dates and URL parameters in the state is an error even when freezing cannot prevent it.')
  .given('An action reads dates and a URL from the current and initial states.')
  .when('The action changes the dates and the URL parameters.')
  .then('With type information, the rule reports each change and ignores reads.')
  .run(async () => {
    const code = `import { KissAction } from 'kiss-for-react';
type State = { date: Date, optional?: Date, url: URL, dates: ReadonlyMap<string, Date> };
class Change extends KissAction<State> {
  reduce() {
    const { date } = this.state;
    date.setTime(date.getTime() + 1);
    this.initialState.optional?.setUTCFullYear(2025);
    this.state.date['setMonth'](0);
    this.state.dates.get('today')?.setDate(1);
    const params = this.state.url.searchParams;
    params.append('q', 'test');
    params.set('q', 'new');
    params.delete('q');
    params.sort();
    this.state.url.pathname = '/other';
    return null;
  }
}`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual([
      'date.setTime', 'this.initialState.optional?.setUTCFullYear', "this.state.date['setMonth']",
      "this.state.dates.get('today')?.setDate", 'params.append', 'params.set', 'params.delete',
      'params.sort', 'this.state.url.pathname',
    ]);
    expect(result.messages.find(m => m.text === 'params.sort')?.message).not.toContain('toSorted');
  });

Bdd(feature)
  .scenario('Writing to binary data shared with the state is an error.')
  .given('The state contains typed arrays, buffers and a data view.')
  .when('A selector writes to the data directly or through a shared view.')
  .then('The rule reports the writes and ignores changes to copies.')
  .run(async () => {
    const code = `/// <reference lib="esnext" />
import { useSelect } from 'kiss-for-react';
type State = { bytes: Uint8Array, view: DataView, buffer: ArrayBuffer, shared: SharedArrayBuffer };
useSelect((state: State) => {
  state.bytes.set([1]);
  state.bytes.setFromHex('ff');
  state.bytes.subarray(1).fill(0);
  state.bytes.slice(1).fill(0);
  new Uint8Array(state.bytes).reverse();
  const view = new DataView(state.buffer);
  view.setFloat64(0, 1);
  new Uint8Array(state.buffer)[0] = 2;
  state.view.setUint32(0, state.view.getUint32(0) + 1);
  state.buffer.resize(8);
  state.buffer.transfer();
  state.shared.grow(32);
  return state.bytes;
});`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual([
      'state.bytes.set', 'state.bytes.setFromHex', 'state.bytes.subarray(1).fill',
      'view.setFloat64', 'new Uint8Array(state.buffer)[0]', 'state.view.setUint32',
      'state.buffer.resize', 'state.buffer.transfer', 'state.shared.grow',
    ]);
  });

Bdd(feature)
  .scenario('Changes through map and set callbacks also affect the state.')
  .given('The state contains dates in maps and sets, including a weak map.')
  .when('A state method changes the collection entries or inserts missing keys.')
  .then('The rule reports changes to keys, values and the collections themselves.')
  .run(async () => {
    const code = `/// <reference lib="esnext" />
import { stateClass } from 'kiss-for-react';
@stateClass class State {
  readonly dates = new Map<Date, Date>();
  readonly days = new Set<Date>();
  readonly cache = new WeakMap<Date, Date>();
  update(date: Date) {
    this.dates.forEach((value, key, map) => {
      value.setHours(0);
      key.setUTCMinutes(0);
      map.clear();
    });
    this.days.forEach(day => day.setSeconds(0));
    this.cache.get(date)?.setUTCMilliseconds(0);
    this.cache.getOrInsert(date, new Date());
    this.dates.getOrInsertComputed(date, () => new Date());
  }
}`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual([
      'value.setHours', 'key.setUTCMinutes', 'map.clear', 'day.setSeconds',
      'this.cache.get(date)?.setUTCMilliseconds', 'this.cache.getOrInsert', 'this.dates.getOrInsertComputed',
    ]);
  });

Bdd(feature)
  .scenario('A callback can change a local copy after reading a date from the state.')
  .given('A map holds dates and a weak set tracks objects in the state.')
  .when('A callback modifies the original date and then a copy assigned to the same parameter.')
  .then('The rule reports only the original date change and the write to the weak set.')
  .run(async () => {
    const code = `import { useSelect } from 'kiss-for-react';
type State = { dates: Map<string, Date>, seen: WeakSet<Date> };
useSelect((state: State) => {
  state.dates.forEach(date => {
    date.setFullYear(2025);
    date = new Date(date.getTime());
    date.setMinutes(1);
    state.seen.add(date);
  });
  return state.dates.size;
});`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual(['date.setFullYear', 'state.seen.add']);
  });

Bdd(feature)
  .scenario('Atomic writes to a shared state array are errors, but atomic reads are allowed.')
  .given('A state has an integer array backed by shared memory.')
  .when('An action uses Atomics to read, write and notify, and also writes to a copy.')
  .then('Only the two writes to the state are reported.')
  .run(async () => {
    const code = `import { KissAction } from 'kiss-for-react';
class Change extends KissAction<{ data: Int32Array<SharedArrayBuffer> }> {
  reduce() {
    const data = this.state.data;
    Atomics.store(data, 0, Atomics.load(data, 1));
    Atomics.add(data, 1, 1);
    Atomics.notify(data, 0);
    Atomics.store(data.slice(), 0, 0);
    return null;
  }
}`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.map(m => m.text)).toEqual(['Atomics.store', 'Atomics.add']);
  });

Bdd(feature)
  .scenario('Copies and unrelated methods with the same names are allowed.')
  .given('A state has a date, a URL and immutable objects with methods named like built-in mutators.')
  .when('An action changes copies, reads state and calls the immutable methods.')
  .then('The rule reports no changes to the state, with or without type information.')
  .run(async () => {
    const code = `import { KissAction } from 'kiss-for-react';
import type { Date as CustomDate } from './custom';
type State = { date: Date, url: URL, custom: CustomDate, pattern: RegExp };
class Change extends KissAction<State> {
  reduce() {
    const copy = new Date(this.state.date.getTime());
    copy.setTime(0);
    new URLSearchParams(this.state.url.searchParams).set('q', 'test');
    this.state.custom.setTime(0);
    this.state.custom.append('a');
    this.state.custom.setUint32(0, 1);
    this.state.pattern.test('abc');
    return null;
  }
}`;
    const files = {'custom.d.ts': `export declare class Date {
  setTime(n: number): Date;
  append(s: string): Date;
  setUint32(i: number, n: number): Date;
}`};
    const result = lint(rule, code, {files});
    expect(result.typeErrors).toEqual([]);
    expect(result.messages).toEqual([]);
    expect(lint(rule, code, {types: false}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Changing this.state in place in an action is an error.')
  .given('An action whose reducer changes this.state in place.')
  .when('The code is linted, with or without type information.')
  .then('There is an error.')
  .example(val('Type information', true), val('Code', 'this.state.count = 5;'), val('Error', 'this.state.count'))
  .example(val('Type information', false), val('Code', 'this.state.count += 5;'), val('Error', 'this.state.count'))
  .example(val('Type information', true), val('Code', 'this.state.count++;'), val('Error', 'this.state.count++'))
  .example(val('Type information', false), val('Code', 'this.state.items[0].done = true;'), val('Error', 'this.state.items[0].done'))
  .example(val('Type information', true), val('Code', 'delete (this.state as any).count;'), val('Error', 'delete (this.state as any).count'))
  .example(val('Type information', false), val('Code', 'Object.assign(this.state, { count: 1 });'), val('Error', 'Object.assign(this.state, { count: 1 })'))
  .example(val('Type information', true), val('Code', 'this.state.items.push(new Item(\'a\'));'), val('Error', 'this.state.items.push'))
  .example(val('Type information', false), val('Code', 'this.state.items.splice(0, 1);'), val('Error', 'this.state.items.splice'))
  .example(val('Type information', true), val('Code', 'this.state.tags.add(\'a\');'), val('Error', 'this.state.tags.add'))
  .example(val('Type information', true), val('Code', 'this.state.byId.delete(\'a\');'), val('Error', 'this.state.byId.delete'))
  .example(val('Type information', true), val('Code', 'this.initialState.items.pop();'), val('Error', 'this.initialState.items.pop'))
  .run(async (ctx) => {
    const types = ctx.example.val('Type information') as boolean;
    const code = `/// <reference lib="es2023.array" />
import { KissAction } from 'kiss-for-react';
${state}
export class Change extends KissAction<State> {
  reduce() {
    ${ctx.example.val('Code')}
    return this.state;
  }
}
`;
    const result = lint(rule, code, {types});
    if (types) expect(result.typeErrors).toEqual([]);
    expect(result.messages.map((m) => m.text)).toEqual([ctx.example.val('Error')]);
    if (!/\.(push|splice|add|delete|pop)$/.test(ctx.example.val('Error') as string)) expect(result.messages[0].message).toBe(ASSIGNMENT);
  });

Bdd(feature)
  .scenario('The message of a mutating method names it, and suggests the method that returns a new array.')
  .given('A selector that sorts the state array in place, and uses the result.')
  .when('The code is linted with type information.')
  .then('There is an error that says to use toSorted.')
  .and('The suggestion replaces sort with toSorted.')
  .run(async (_) => {
    const code = `/// <reference lib="es2023.array" />
import { useSelect } from 'kiss-for-react';
${state}
export function Items() {
  const items = useSelect((state: State) => state.items.sort((a, b) => a.text.localeCompare(b.text)));
  return items.length;
}
`;
    const result = lint(rule, code);
    expect(result.messages.map((m) => m.text)).toEqual(['state.items.sort']);
    expect(result.messages[0].message).toBe(
      '`sort` changes the state in place. Kiss compares states by identity, so the components don\'t re-render, ' +
      'and the change isn\'t persisted. Create a new state instead, for example with `toSorted`.');
    expect(result.messages[0].suggestions).toEqual(['Use `toSorted`, which returns a new array.']);
    expect(result.withSuggestion(0, 0)).toContain('state.items.toSorted((a, b) => a.text.localeCompare(b.text))');
  });

Bdd(feature)
  .scenario('Changing the state parameter of selectors, conditions and update functions is an error.')
  .given('A function that gets the state, and changes it in place.')
  .when('The code is linted, with or without type information.')
  .then('There is an error.')
  .example(val('Type information', true), val('Code', 'useSelect((state: State) => state.items.reverse())'))
  .example(val('Type information', false), val('Code', 'useObject((state: State) => ({ items: state.items.sort() }))'))
  .example(val('Type information', true), val('Code', 'store.waitCondition((state) => { state.count = 1; return true; }, { timeoutMillis: 100 })'))
  .example(val('Type information', false), val('Code', 'store.dispatchWhen(new Increment(), (state) => state.items.push(new Item(\'a\')) > 0, { timeoutMillis: 100 })'))
  .example(val('Type information', true), val('Code', 'dispatchWhen(new Increment(), (state: State) => { state.count++; return true; }, { timeoutMillis: 100 })'))
  .example(val('Type information', false), val('Code', 'store.dispatch(new UpdateStateAction((state: State) => { state.count = 0; return state; }))'))
  .example(val('Type information', true), val('Code', 'useSelect(({ items }: State) => items.pop())'))
  .run(async (ctx) => {
    const types = ctx.example.val('Type information') as boolean;
    const code = `/// <reference lib="es2023.array" />
import { createStore, KissAction, UpdateStateAction, useDispatchWhen, useObject, useSelect } from 'kiss-for-react';
${state}
class Increment extends KissAction<State> {
  reduce() { return this.state.add(1); }
}

const store = createStore<State>({ initialState: new State() });

export function Items() {
  const dispatchWhen = useDispatchWhen();
  return ${ctx.example.val('Code')};
}
`;
    const result = lint(rule, code, {types});
    if (types) expect(result.typeErrors).toEqual([]);
    expect(result.messages.length).toBe(1);
  });

Bdd(feature)
  .scenario('Changing the state parameter of the function returned by an async reducer is an error.')
  .given('An async reducer that returns a function that changes its state parameter.')
  .when('The code is linted, with or without type information.')
  .then('There is an error.')
  .example(val('Type information', true))
  .example(val('Type information', false))
  .run(async (ctx) => {
    const code = `/// <reference lib="es2023.array" />
import { KissAction } from 'kiss-for-react';
${state}
export class AddItem extends KissAction<State> {
  async reduce() {
    const item = await Promise.resolve(new Item('a'));
    return (state: State) => {
      state.items.push(item);
      return state;
    };
  }
}
`;
    const result = lint(rule, code, {types: ctx.example.val('Type information') as boolean});
    expect(result.messages.map((m) => m.text)).toEqual(['state.items.push']);
  });

Bdd(feature)
  .scenario('With type information, variables that hold parts of the state are followed.')
  .given('An action that reads parts of the state into variables, and changes them.')
  .when('The code is linted with and without type information.')
  .then('With type information, there is an error.')
  .and('Without type information, there is no error.')
  .example(val('Code', 'const items = this.state.items; items.push(new Item(\'a\'));'))
  .example(val('Code', 'const { items } = this.state; items.length = 0;'))
  .example(val('Code', 'for (const item of this.state.items) item.done = true;'))
  .example(val('Code', 'this.state.items.forEach((item) => { item.done = true; });'))
  .example(val('Code', 'const item = this.state.byId.get(\'a\'); if (item) item.done = true;'))
  .example(val('Code', 'this.state.items.at(0)!.done = true;'))
  .run(async (ctx) => {
    const code = `/// <reference lib="es2023.array" />
import { KissAction } from 'kiss-for-react';
${state}
export class Change extends KissAction<State> {
  reduce() {
    ${ctx.example.val('Code')}
    return null;
  }
}
`;
    const result = lint(rule, code);
    expect(result.typeErrors).toEqual([]);
    expect(result.messages.length).toBe(1);
    expect(result.messages[0].message).toContain('changes the state in place.');
    expect(lint(rule, code, {types: false}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Changing the state from useAllState, or from useSelect, in a component is an error.')
  .given('A component that changes the state it got from useAllState or useSelect.')
  .when('The code is linted, with or without type information.')
  .then('There is an error.')
  .example(val('Type information', true), val('Hook', 'const state = useAllState<State>();'), val('Code', 'state.items.push(new Item(text))'))
  .example(val('Type information', false), val('Hook', 'const items = useSelect((state: State) => state.items);'), val('Code', 'items.push(new Item(text))'))
  .run(async (ctx) => {
    const code = `/// <reference lib="es2023.array" />
import { useAllState, useSelect } from 'kiss-for-react';
${state}
export function AddItem({ text }: { text: string }) {
  ${ctx.example.val('Hook')}
  return <button onClick={() => ${ctx.example.val('Code')}}>Add</button>;
}
`;
    const result = lint(rule, code, {types: ctx.example.val('Type information') as boolean});
    expect(result.messages.map((m) => m.text)).toEqual([`${(ctx.example.val('Code') as string).split('(')[0]}`]);
  });

Bdd(feature)
  .scenario('With type information, changing store.state is an error.')
  .given('A function that pushes to store.state.items.')
  .when('The code is linted with type information.')
  .then('There is an error.')
  .run(async (_) => {
    const code = `/// <reference lib="es2023.array" />
import { createStore } from 'kiss-for-react';
${state}
const store = createStore<State>({ initialState: new State() });
export function addItem(text: string) {
  store.state.items.push(new Item(text));
}
`;
    expect(lint(rule, code).messages.map((m) => m.text)).toEqual(['store.state.items.push']);
  });

Bdd(feature)
  .scenario('Creating a new state, and changing new objects, is fine.')
  .given('An action that creates new arrays and objects, changes them, and returns a new state.')
  .and('It calls methods of the state class named add and set, which return a new state.')
  .and('It sorts a copy of the state array.')
  .when('The code is linted, with or without type information.')
  .then('There are no errors.')
  .example(val('Type information', true))
  .example(val('Type information', false))
  .run(async (ctx) => {
    const code = `/// <reference lib="es2023.array" />
import { KissAction, useSelect } from 'kiss-for-react';
${state}
export class AddItem extends KissAction<State> {
  constructor(readonly text: string) { super(); }
  private cache: Item[] = [];
  reduce() {
    const items = [...this.state.items, new Item(this.text)];
    items.sort((a, b) => a.text.localeCompare(b.text));
    const copy = this.state.items.slice();
    copy.reverse();
    this.cache.push(new Item('b'));
    const sorted = this.state.items.toSorted((a, b) => a.text.localeCompare(b.text));
    let s = this.state;
    s = s.add(1).set(2);
    return new State(items, s.count + sorted.length, this.state.tags, this.state.byId);
  }
}

export function Count() {
  return useSelect((state: State) => state.items.filter((i) => i.done).sort().length);
}
`;
    const types = ctx.example.val('Type information') as boolean;
    const result = lint(rule, code, {types});
    if (types) expect(result.typeErrors).toEqual([]);
    expect(result.messages).toEqual([]);
  });

Bdd(feature)
  .scenario('With type information, methods of classes that are not arrays, maps or sets are fine.')
  .given('A state class with a list class, whose push and sort methods return a new list.')
  .and('An action that calls them on the state.')
  .when('The code is linted with type information.')
  .then('There are no errors.')
  .run(async (_) => {
    const code = `/// <reference lib="es2023.array" />
import { KissAction } from 'kiss-for-react';

class TodoList {
  constructor(readonly items: readonly string[] = []) {}
  push(item: string) { return new TodoList([...this.items, item]); }
  sort() { return new TodoList(this.items.toSorted()); }
}

class State {
  constructor(readonly todos: TodoList = new TodoList()) {}
}

export class AddTodo extends KissAction<State> {
  reduce() { return new State(this.state.todos.push('a').sort()); }
}
`;
    expect(lint(rule, code).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('this.state outside actions is not reported.')
  .given('A class that is not an action, which changes its own state field.')
  .when('The code is linted.')
  .then('There are no errors.')
  .run(async (_) => {
    const code = `class Counter {
  state = { count: 0, items: [] as string[] };
  increment() {
    this.state.count++;
    this.state.items.push('a');
  }
}
export const counter = new Counter();
`;
    expect(lint(rule, code).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Without type information, the methods of maps and sets are not reported.')
  .given('An action that calls add on a set of the state, and add on the state itself.')
  .when('The code is linted with and without type information.')
  .then('With type information, only the add of the set is an error.')
  .and('Without type information, there are no errors, since add may be a method that returns a new state.')
  .example(val('Type information', true))
  .example(val('Type information', false))
  .run(async (ctx) => {
    const types = ctx.example.val('Type information') as boolean;
    const code = `import { KissAction } from 'kiss-for-react';
${state}
export class Change extends KissAction<State> {
  reduce() {
    this.state.tags.add('a');
    return this.state.add(1);
  }
}
`;
    expect(lint(rule, code, {types}).messages.map((m) => m.text)).toEqual(types ? ['this.state.tags.add'] : []);
  });
