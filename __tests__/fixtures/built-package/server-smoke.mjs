// The ESM twin of `server-smoke.cjs`: loads the BUILT package under the `react-server` export
// condition, with Node native ESM: `node --conditions=react-server server-smoke.mjs`.
// Prints `function:undefined:undefined:2`.
import React from 'react';
import * as kiss from 'kiss-for-react';

class Increment extends kiss.KissAction {
  reduce() {
    return { count: this.state.count + 1 };
  }
}

const store = kiss.createStore({ initialState: { count: 1 }, logger: () => {} });
store.dispatch(new Increment());
const createAction = kiss.configureActions();
const Functional = () => createAction({ type: Functional, reduce() { return null; } });
if (store.isWaiting(Functional)) throw new Error('Factory queries must not execute actions.');
store.dispatch(Functional());
if (!(Functional() instanceof kiss.KissAction)) throw new Error('Expected a real action.');
const Direct = () => kiss.createAction({type: Direct, reduce() {return null;}});
store.dispatch(Direct());
if (!(Direct() instanceof kiss.KissAction)) throw new Error('Expected a direct action.');
process.stdout.write([typeof kiss.createStore, typeof kiss.useSelect, typeof React.createContext, store.state.count].join(':'));
