Feature: LogOut without a persistor

  Scenario: Without a persistor, reset returns the store state to the given initial-state.
    Given A store without a persistor, and a state that was changed by actions.
    When We call reset with a new initial-state.
    Then When reset returns, the store state is the initial-state.

  Scenario: A store without a persistor starts the new action on the given state.
    Given A store with a count of five.
    When The store resets to ten with an action that increments the count.
    Then The count is eleven.

  Scenario: Without a persistor, during reset the store does not accept new actions. After reset it does.
    Given A store without a persistor.
    When We dispatch an action while reset is running.
    Then Dispatch throws a StoreException without running the action.
    And Actions dispatched after reset returns are accepted.

  Scenario: Without a persistor, reset clears the internal action props, so fresh actions run again.
    Given A store without a persistor.
    And An action with fresh, that was dispatched, and whose data is still fresh.
    When We call reset.
    And The action with fresh is dispatched again.
    Then It runs again, even though its fresh period has not ended.
