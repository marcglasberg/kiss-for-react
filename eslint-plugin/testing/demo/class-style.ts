/* eslint-disable kiss-for-react/prefer-class-actions */
import { configureActions } from 'kiss-for-react';

const createAction = configureActions<number>();

// kiss-for-react/prefer-class-actions
// This file requires class actions. Define this function action as a class.
export const Increment = (amount: number) => createAction({
  type: Increment,
  reduce(): number { return this.state + amount; },
});
