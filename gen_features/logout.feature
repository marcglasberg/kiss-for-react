Feature: LogOut

  Scenario: After reset, the store state is the given initial-state.
    Given A store with a persistor, and a state that was changed by actions.
    When We call reset with a new initial-state.
    Then When reset returns, the store state is the initial-state.

  Scenario: reset deletes the persisted state, and then persists the initial-state.
    Given A store with a persistor, and a persisted state.
    When We call reset.
    Then The persisted state is deleted.
    And The initial-state is persisted afterwards.

  Scenario: reset waits until all the logout work is done before returning.
    Given A store with a slow persistor.
    When We await reset.
    Then It returns only after the deletion and the persistence of the initial-state.

  Scenario: After reset, the persistor keeps persisting new state changes.
    Given A store with a persistor.
    When We call reset.
    And Then dispatch an action that changes the state.
    Then The new state is persisted.
    And The persistor is not paused.

  Scenario: During reset the store does not accept new actions. After reset it does.
    Given A store with a persistor.
    When We dispatch an action while reset is running.
    Then Dispatch throws a StoreException without running the action.
    And Actions dispatched after reset returns are accepted.

  Scenario: A late result cannot overwrite the state saved by reset.
    Given A store with a persistor and an action waiting for a response.
    When The store resets and then the response arrives.
    Then Both the store and the persistor keep the new state.

  Scenario: reset cancels a pending throttled persistence.
    Given A store with a persistor that has a throttle.
    And A state change that is waiting for the throttle to persist.
    When We call reset.
    Then The pending state is never persisted.

  Scenario: reset called while the state is being persisted waits for that persistence to finish.
    Given A store with a slow persistor.
    And A state change that is currently being persisted.
    When We call reset and await it.
    Then The state is only deleted after the ongoing persistence finishes.
    And reset only returns after the whole logout is done.

  Scenario: reset keeps persistence paused when deleting the state fails.
    Given A store with a persistor whose deleteState throws.
    When We call reset.
    Then reset rejects with the error.
    And The store accepts actions again and keeps persistence paused.
