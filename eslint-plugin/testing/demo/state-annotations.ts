/* eslint-disable kiss-for-react/missing-type-name */
/* eslint-disable kiss-for-react/missing-state-class */

// Optional annotations make state classes visible to readers, AI agents, and tools.
import { stateClass, Store } from 'kiss-for-react';

// kiss-for-react/missing-state-class
// User is nested state and needs its own @stateClass annotation.
// kiss-for-react/missing-type-name
// ClassPersistor also needs a stable typeName on User.
export class User {}

@stateClass('AnnotatedState')
export class AnnotatedState {
  constructor(readonly user: User) {}
}

export declare const store: Store<AnnotatedState>;

// kiss-for-react/missing-state-class
// The store state does not contain this service. Remove the decorator.
@stateClass('Service') export class Service {}
