Feature: LogOut and dispatchWhen

  Scenario: A dispatchWhen met by the state that reset applies is not dispatched.
    Given A store with a persistor, and the user "bob" logged in.
    And A dispatchWhen, to log in "bob" again when there is no user.
    When reset runs, and changes the state to the initial-state, with no user.
    Then The dispatchWhen action is not dispatched.
    And The state is the initial-state of reset.
    And The persisted state is the initial-state of reset.

  Scenario Outline: Actions dispatched by the [Observer] while reset applies its state are not dispatched.
    Given A [Observer] that dispatches an action to log in "bob", when reset applies its state.
    When reset runs, and changes the state to the initial-state, with no user.
    Then The action dispatched by the [Observer] is not dispatched.
    And The state is the initial-state of reset.
    Examples: 
      | Observer       |
      | stateObserver  |
      | actionObserver |

  Scenario: A dispatchWhen called before reset is cancelled by reset.
    Given A dispatchWhen, called before reset, to dispatch an action when n is 5.
    And It has a timeout of 50 ms, and an onTimeout.
    When reset runs and finishes, and then the state changes to n = 5.
    Then The dispatchWhen action is not dispatched.
    And The onTimeout is not called, even after the timeout.

  Scenario: A dispatchWhen called after reset works normally.
    Given A reset that already finished.
    And A dispatchWhen, to dispatch an action when n is 5.
    When The state changes to n = 5.
    Then The dispatchWhen action is dispatched.
