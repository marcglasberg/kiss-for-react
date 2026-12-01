/* eslint-disable kiss-for-react/prefer-plain-object-state */
import {createStore} from 'kiss-for-react';

class State {
  static initialState = new State();
  constructor(readonly count = 0) {}
}

// kiss-for-react/prefer-plain-object-state
// This project requires plain object state.
export const store = createStore<State>({initialState: State.initialState});
