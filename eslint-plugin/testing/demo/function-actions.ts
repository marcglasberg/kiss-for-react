/* eslint-disable kiss-for-react/function-action-return-types */
/* eslint-disable kiss-for-react/function-action-definition */
import { configureActions, createAction as directAction, KissAction } from 'kiss-for-react';

const createAction = configureActions<number>();
const Correct = () => createAction({
  type: Correct,
  // kiss-for-react/function-action-return-types
  // Annotate the reducer return so custom action members retain their types.
  reduce() { return null; },
});

const Wrong = () => createAction({
  // kiss-for-react/function-action-definition
  // Use the enclosing factory, Wrong, as this action's identity.
  type: Correct,
  reduce(): null { return null; },
});

export { Correct, Wrong };

// kiss-for-react/function-action-return-types
// The configured creator already supplies number. Infer the factory return.
const Redundant = (): KissAction<number> => createAction({type:Redundant, reduce():null{return null;}});

// kiss-for-react/function-action-return-types
// A direct creator needs an explicit KissAction<number> factory return.
// @ts-expect-error This negative example also produces a TypeScript inference cycle.
const DirectMissing = () => directAction({type:DirectMissing, reduce():null{return null;}});

// @ts-expect-error This negative example loses contextual members until toString is annotated.
const DependentReturn = () => createAction({type:DependentReturn, amount:1,
  // kiss-for-react/function-action-return-types
  // Annotate toString(): string because its result depends on a custom member.
  // @ts-expect-error The unannotated callback cannot resolve the custom amount field.
  toString() {return this.amount.toString();},
  reduce():null{return null;},
});

const HiddenReturn = () => createAction({type:HiddenReturn,
  // kiss-for-react/function-action-return-types
  // Use number, since any would hide the getter and setter types.
  get value():any {return 1;},
  reduce():null{return null;},
});

export {Redundant, DirectMissing, DependentReturn, HiddenReturn};
