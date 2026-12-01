/* eslint-disable kiss-for-react/prefer-class-state */
import {createStore} from 'kiss-for-react';

type State = {readonly count: number};

// kiss-for-react/prefer-class-state
// This project requires class state.
export const store = createStore<State>({initialState: {count: 0}});
