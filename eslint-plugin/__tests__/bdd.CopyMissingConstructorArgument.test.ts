import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { lint } from '../testing/lint';

reporter(new FeatureFileReporter());
const feature = new Feature('Lint: copy-missing-constructor-argument');
const rule = 'copy-missing-constructor-argument';

const stateWith = (method: string, params = 'readonly name: string, readonly active = false') => `
import { createStore } from 'kiss-for-react';
class State {
  constructor(${params}) {}
  ${method}
}
export const store = createStore<State>({ initialState: new State('Mary', true) });
`;

Bdd(feature)
  .scenario('A copy accepts a field but silently resets it to its default.')
  .given('A state class with a default value for active.')
  .when('The method returns a new state without the argument for active.')
  .then('TypeScript accepts the call, but the rule warns about active.')
  .example(val('Method', 'copy(changes: Partial<State>) { return new State(changes.name ?? this.name); }'))
  .example(val('Method', 'copyWith({ name = this.name, active = this.active }: Partial<State>) { return new State(name); }'))
  .run(async (ctx) => {
    const code = stateWith(ctx.example.val('Method'));
    for (const types of [true, false]) {
      const result = lint(rule, code, {types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages).toHaveLength(1);
      expect(result.messages[0].message).toContain('active');
    }
  });

Bdd(feature)
  .scenario('One return path omits two fields.')
  .given('A defaulted field and an optional field.')
  .when('Only one branch of the copy omits the arguments.')
  .then('One warning identifies both fields on that branch.')
  .run(async () => {
    const result = lint(rule, stateWith(`copy(c: Partial<State>) {
      return c.name ? new State(c.name) : new State(this.name, this.active, this.email);
    }`, 'readonly name: string, readonly active = false, readonly email?: string'));
    expect(result.typeErrors).toEqual([]);
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].text).toBe('new State(c.name)');
    expect(result.messages[0].message).toContain('active');
    expect(result.messages[0].message).toContain('email');
  });

Bdd(feature)
  .scenario('The rule only checks clear omissions in copies of state classes.')
  .given('A constructor with a default value.')
  .when('The copy supplies all arguments or the constructor call is outside the check.')
  .then('There is no warning.')
  .example(val('Method', 'copy(c: Partial<State>) { return new State(c.name ?? this.name, c.active ?? this.active); }'))
  .example(val('Method', 'copy(...args: [string, boolean]) { return new State(...args); }'))
  .example(val('Method', 'copy(c: Partial<State>) { return Object.assign(new State(this.name), this, c); }'))
  .example(val('Method', 'copy() { const other = new State(this.name); return this; }'))
  .example(val('Method', 'copy() { const State = Date; return new State(0); }'))
  .example(val('Method', 'static copy() { return new State("Initial"); }'))
  .example(val('Method', 'withName(name: string) { return new State(name); }'))
  .run(async (ctx) => {
    expect(lint(rule, stateWith(ctx.example.val('Method')), {types: false}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('Some constructor arguments are outside the scope of the rule.')
  .given('A constructor with {Parameters}.')
  .when('A copy passes only the name.')
  .then('There is no warning.')
  .example(val('Parameters', 'readonly name: string, private readonly active = false'))
  .example(val('Parameters', 'readonly name: string, active = false'))
  .example(val('Parameters', 'readonly name: string, readonly active: boolean'))
  .run(async (ctx) => {
    const code = stateWith('copy() { return new State(this.name); }', ctx.example.val('Parameters'));
    expect(lint(rule, code, {types: false}).messages).toEqual([]);
  });
