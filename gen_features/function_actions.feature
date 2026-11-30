Feature: Function actions

  Scenario: The typed factory reference is available as non-enumerable instance metadata.
    Given A function action that reads its own type through this.
    When The action is created and its reducer reads that reference.
    Then The reference is the original factory and does not appear among enumerable payload fields.

  Scenario: Function action errors keep observer identity and after-error behavior.
    Given Actions that fail in before, reduce, or after, with store observers installed.
    When Each action runs through the normal dispatch pipeline.
    Then Observers receive the executed instance, wrapped failures are recorded, and after errors do not undo state.

  Scenario: Function actions can be cancelled before dispatch and during before.
    Given An action already cancelled and another action waiting in its before method.
    When The actions are dispatched and the waiting factory is cancelled.
    Then Neither reducer changes state and both instances report cancellation.

  Scenario: Direct creators share lifecycle behavior and factory identity with configured creators.
    Given A direct async factory, a configured factory, and a class action in one store.
    When A wait is registered before factory invocation and all three forms are dispatched.
    Then The original instance completes the wait and all state changes use the same lifecycle.

  Scenario: Action creation does not capture state before the store is ready.
    Given An action created before a store loads its persisted state.
    When The store finishes loading and then dispatches that action.
    Then Both the reducer and initialState use the loaded state and resource cleanup still works.

  Scenario: Extracted ordinary methods lose their receiver and enclosing arrows preserve it.
    Given A custom method that reads an instance field.
    When The reducer calls the method normally, as an extracted function, and through an enclosing arrow.
    Then The normal call and arrow use the instance and the extracted call has no receiver.

  Scenario: Mixed type queries preserve class subclass matching and exact failure identity.
    Given A pending subclass action and a function factory in the same readonly type list.
    When The subclass finishes with an error and type queries inspect its parent.
    Then Waiting includes subclasses, but failure queries and exact waits do not replace constructor identity.

  Scenario: Custom methods and accessors use the real action and retain per-instance data.
    Given Two actions from one factory with custom fields, methods, and a getter with a setter.
    When The actions are described and dispatched to different stores.
    Then Getters run only when read, methods use the real receiver, and the instances remain independent.

  Scenario: State stays live across awaits while initialState and closures belong to one dispatch.
    Given Two pending actions created before dispatch and another action that changes the state.
    When Each pending action finishes and dispatches a class action.
    Then Each callback sees current state and its own arguments, while initialState keeps its dispatch snapshot.

  Scenario: Factories identify actions before their first call without executing application code.
    Given A factory with required arguments and a wait registered before any action exists.
    When The action is created, queried through readonly mixed lists, and cancelled.
    Then Queries never call the factory, Suspense reuses its promise, and waits return the original instance.

  Scenario: Mocks can be registered before creation and can replace or suppress function and class actions.
    Given A factory that records calls and a mock installed before its first call.
    When The mock is replaced, removed, and cleared, and class actions dispatch function actions.
    Then Mocks receive actual instances and each registration affects only the selected action type.

  Scenario: Equal factory names have independent failures, and independent stores share no execution data.
    Given Two different factories with the same function name and one helper shared by two stores.
    When One action fails with a keyed user exception and its error is cleared.
    Then Only the dispatched factory in its own store has a failure and its name remains readable.

  Scenario: Invalid definitions fail without evaluating accessors, while undefined optional callbacks keep defaults.
    Given JavaScript definitions with invalid required values, reserved fields, or callback accessors.
    When The configured creator constructs the definitions.
    Then Invalid definitions throw StoreException and an omitted polling callback still receives the existing validation.

  Scenario: Function actions retain lifecycle order, swallowed errors, and self-wait protection.
    Given An action with async before, a reducer, an error wrapper, and after.
    When The reducer waits for its own factory and the wrapper swallows that error.
    Then The existing self-wait error is produced and after runs with the action receiver.
