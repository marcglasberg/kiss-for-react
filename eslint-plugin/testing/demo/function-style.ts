/* eslint-disable kiss-for-react/prefer-function-actions */
import { KissAction } from 'kiss-for-react';

// kiss-for-react/prefer-function-actions
// This file requires function actions. Define this action with createAction.
export class Increment extends KissAction<number> {
  constructor(readonly amount: number) { super(); }
  reduce() { return this.state + this.amount; }
}
