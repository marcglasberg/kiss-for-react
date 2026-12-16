import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import plugin from '../src/index';
import { lint } from '../testing/lint';

reporter(new FeatureFileReporter());
const feature = new Feature('Lint: no-fetch-in-component-or-hook');
const rule = 'no-fetch-in-component-or-hook';

Bdd(feature)
  .scenario('Teams can opt in to keeping network requests out of components and hooks.')
  .given('A project using the recommended config.')
  .when('The project enables the rule explicitly.')
  .then('The rule is available but off by default.')
  .run(async () => {
    expect(plugin.rules[rule]).toBeDefined();
    expect(plugin.configs.recommended.rules?.[`kiss-for-react/${rule}`]).toBeUndefined();
  });

Bdd(feature)
  .scenario('Requests in effects and event handlers are still part of the component.')
  .given('A component without any Kiss imports and a custom hook that returns a callback.')
  .when('They fetch data directly, in an effect, and in callbacks.')
  .then('Each request is reported once, with or without type information.')
  .run(async () => {
    const code = `import { useEffect } from 'react';
function Users() {
  void fetch('/users');
  useEffect(() => { void window.fetch('/profile'); }, []);
  async function reload() { await globalThis.fetch('/users'); }
  return <button onClick={reload} />;
}
const useSave = () => () => fetch('/save', {method: 'POST'});`;
    for (const types of [true, false]) {
      const result = lint(rule, code, {types});
      expect(result.typeErrors).toEqual([]);
      expect(result.messages.map(m => m.text)).toEqual(['fetch', 'window.fetch', 'globalThis.fetch', 'fetch']);
      expect(result.messages[0].message).toContain('action');
    }
  });

Bdd(feature)
  .scenario('React wrappers and class components can also make direct requests.')
  .given('Components using memo, forwardRef, Component and PureComponent.')
  .when('They use fetch in callbacks or lifecycle methods.')
  .then('The requests are reported.')
  .run(async () => {
    const code = `import React, { PureComponent as Base } from 'react';
const Card = React.memo(() => <button onClick={() => fetch('/card')} />);
const Input = React.forwardRef(() => { fetch('/input'); return null; });
class List extends React.Component { componentDidMount() { fetch('/list'); } }
class User extends Base { refresh = () => fetch('/user'); }`;
    expect(lint(rule, code, {types: false}).messages.map(m => m.text)).toEqual(Array(4).fill('fetch'));
  });

Bdd(feature)
  .scenario('Axios requests include calls through a local client.')
  .given('An Axios import under another name and a client created with it.')
  .when('A custom hook sends requests and uses a utility method.')
  .then('Only the requests are reported.')
  .run(async () => {
    const code = `import http from 'axios';
const client = http.create();
function useUsers() {
  http('/list');
  http.get('/user');
  http.isAxiosError(null);
  client.post('/new');
  client({url: '/list'});
  http.create().request({url: '/user'});
}`;
    expect(lint(rule, code, {types: false}).messages.map(m => m.text))
      .toEqual(['http', 'http.get', 'client.post', 'client', 'http.create().request']);
  });

Bdd(feature)
  .scenario('Network calls in actions and services are allowed.')
  .given('A service, a class action and a function action that fetch data.')
  .when('A component dispatches an action and uses an effect to focus an input.')
  .then('There are no warnings.')
  .run(async () => {
    const code = `import axios from 'axios';
import { configureActions, KissAction, useStoreEffect } from 'kiss-for-react';
async function loadUsers() { return axios.get('/users'); }
class LoadUsers extends KissAction<State> {
  async reduce() { await fetch('/users'); return null; }
}
const createAction = configureActions<State>();
const Load = () => createAction({ type: Load, async reduce() { await fetch('/users'); return null; } });
function Page() {
  useEffect(() => input.current?.focus(), []);
  useStoreEffect({ onMount: store => store.dispatch(new LoadUsers()) });
  return <input ref={input} />;
}`;
    expect(lint(rule, code, {types: false}).messages).toEqual([]);
  });

Bdd(feature)
  .scenario('A component dispatches an inline action instead of sending the request itself.')
  .given('A component containing a local class action and a configured function action.')
  .when('The actions and a separate event handler all use fetch.')
  .then('Only the request in the event handler is reported.')
  .run(async () => {
    const code = `import { configureActions, KissAction } from 'kiss-for-react';
const createAction = configureActions<State>();
function Page() {
  class Load extends KissAction<State> {
    async reduce() { await fetch('/users'); return null; }
  }
  const Save = () => createAction({ type: Save, async reduce() { await fetch('/save'); return null; } });
  return <button onClick={() => { store.dispatch(Save()); window.fetch('/extra'); }} />;
}`;
    expect(lint(rule, code, {types: false}).messages.map(m => m.text)).toEqual(['window.fetch']);
  });

Bdd(feature)
  .scenario('Unrelated functions with the same names are allowed.')
  .given('Local parameters, an unrelated import and an ordinary object with a fetch method.')
  .when('A hook calls those functions.')
  .then('There are no warnings.')
  .run(async () => {
    const code = `import axios from './local';
function useItems(fetch, window, cache) {
  fetch();
  window.fetch();
  cache.fetch();
  axios.get('item');
}`;
    expect(lint(rule, code, {types: false}).messages).toEqual([]);
  });
