Feature: LogOut keeps the persistor paused and the store shut down

  Scenario: A successful reset resumes a persistor paused before reset.
    Given A store with a persistor, and a state that was changed by actions.
    And The persistor is paused.
    When We call reset.
    Then The persisted state is deleted, and the initial-state is persisted.
    And After reset, the persistor saves state changes again.

  Scenario: A caller can pause persistence again after a successful reset.
    Given A store that has just logged out.
    And We pause persistence and change the state.
    When The persistor is resumed.
    Then The new state is persisted.

  Scenario: A store that is shut down rejects reset without changing the persisted state.
    Given A store with a persistor, and a state that was changed by actions.
    And The store is shut down.
    When We call reset.
    Then The call rejects and the store and persisted state are unchanged.
    And After reset, the store still does not accept new actions.

  Scenario: Without a persistor, a store that is shut down also rejects reset.
    Given A store without a persistor, and a state that was changed by actions.
    And The store is shut down.
    When We call reset.
    Then The call rejects and the state remains unchanged.
    And After reset, the store still does not accept new actions.

  Scenario: A persistor paused while reset is running stays paused after reset.
    Given A store with a persistor.
    And reset is running.
    When The persistor is paused.
    Then After reset, state changes are not persisted, since the persistor is still paused.

  Scenario: A persistor resumed while reset is running does not persist the old state.
    Given A store with a persistor, and a persisted state.
    And reset is running, and is deleting the persisted state.
    When The persistor is resumed.
    Then The old state is not persisted again. Only the initial-state is persisted.
    And After reset, the persistor persists the new state changes.

  Scenario: Shutting down the store during reset stops the reset.
    Given A store with a persistor.
    And reset is running.
    When The store is shut down.
    Then The reset rejects before applying the initial state.
    And After reset, the store still does not accept new actions.

  Scenario: A second reset cannot replace the initial state of a reset in progress.
    Given A store with a persistor, that is not shut down, and whose persistor is not paused.
    When We call reset twice, without waiting for the first one to finish.
    Then The second call rejects and the first call applies its initial state.
    And The store accepts new actions, and they are persisted.
