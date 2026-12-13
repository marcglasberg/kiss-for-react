Feature: LogOut discards the actions dispatched before it

  Scenario Outline: An action dispatched before reset does not change the state when it finishes after reset.
    Given A store with a persistor.
    And An action that loads the user "bob", with an [Kind].
    And The action was dispatched, and is still running.
    When reset runs and finishes, and only then the action finishes.
    Then The state is still the initial-state of reset.
    And The persisted state is also the initial-state of reset.
    And The action finishes as aborted, not as failed.
    Examples: 
      | Kind                      |
      | ASYNC reduce              |
      | ASYNC before, SYNC reduce |

  Scenario Outline: An action dispatched before reset that fails after reset does not fail, and its error is not shown.
    Given An action that fails with [Error] when it finishes.
    And The action was dispatched, and is still running.
    When reset runs and finishes, and only then the action fails.
    Then The action finishes as aborted, not as failed.
    And The error is not given to the errorObserver.
    And No error is shown to the user.
    And The action does not count as failed.
    Examples: 
      | Error           |
      | an Error        |
      | a UserException |

  Scenario Outline: An action dispatched before reset cannot dispatch other actions after reset.
    Given An action that, when it finishes, dispatches another action with [Method].
    And The action was dispatched, and is still running.
    When reset runs and finishes, and only then the action dispatches the other action.
    Then The other action is not dispatched.
    And The state is still the initial-state of reset.
    Examples: 
      | Method             |
      | dispatch           |
      | dispatchAndWait    |
      | dispatchSync       |
      | dispatchAll        |
      | dispatchAndWaitAll |
      | dispatchWhen       |

  Scenario: A dispatchWhen called by an action before reset does not dispatch after reset.
    Given An action that called dispatchWhen, to dispatch another action when n is 5.
    And The action finished, before reset.
    When reset runs and finishes, and then the state changes to n = 5.
    Then The other action is not dispatched.

  Scenario: An OptimisticCommand dispatched before reset does not apply the server response after reset.
    Given An OptimisticCommand that saves the user name, and puts the server response in the state.
    And The command was dispatched, and its optimistic value was applied.
    When reset runs and finishes, and only then the server responds.
    Then The server response is not applied.
    And The state is still the initial-state of reset.
    And The command finishes as aborted, not as failed.

  Scenario: An action that calls reset and waits for it cannot change the state, or dispatch actions, after it.
    Given An action that calls reset and waits for it.
    And After reset, the action dispatches another action, and changes the state.
    When The action is dispatched.
    Then The other action is not dispatched.
    And The state is the initial-state of reset.
    And The action finishes as aborted, since it was dispatched before reset.

  Scenario: Actions dispatched after reset run normally, and so do the actions they dispatch.
    Given A reset that already finished.
    When An action is dispatched, which dispatches another action.
    Then Both actions run, and change the state.

  Scenario: An action dispatched before reset, which finished before reset, is not affected.
    Given An ASYNC action that loads the user "bob".
    When The action finishes, and only then reset runs.
    Then The action completed OK, and changed the state before reset.
    And After reset, the state is the initial-state of reset.
