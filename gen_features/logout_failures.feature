Feature: LogOut failures

  Scenario Outline: If deleting the persisted state fails, reset rejects before replacing the state.
    Given A store with a persistor, and a saved state.
    And The persistor fails to delete the saved state.
    And The store has <Observer>.
    When We call reset with a new initial-state.
    Then The store and the persistor keep their previous state.
    And The persistor does not attempt an initial save.
    And The errorObserver got the delete error, with a null action, before reset rejected.
    And reset rejects with the delete error.
    And There is no unhandled promise rejection.
    Examples: 
      | Observer              |
      | no errorObserver      |
      | returns null          |
      | returns the error     |
      | returns another error |

  Scenario Outline: If saving the initial-state fails, reset still resets the state, and then rejects.
    Given A store with a persistor, and a saved state.
    And The persistor deletes the saved state, but fails to save the initial-state.
    And The store has <Observer>.
    When We call reset with a new initial-state.
    Then The store state is the initial-state.
    And The errorObserver got the save error, with a null action, before reset rejected.
    And reset rejects with the save error.
    And There is no unhandled promise rejection.
    And Only an explicit resume retries the failed initial save.
    Examples: 
      | Observer              |
      | no errorObserver      |
      | returns null          |
      | returns the error     |
      | returns another error |

  Scenario: If deletion fails, the initial save is skipped even when it would fail too.
    Given A store with a persistor, and a saved state.
    And The persistor fails to delete the saved state, and fails to save the initial-state.
    And The store has an errorObserver.
    When We call reset with a new initial-state.
    Then The store state is unchanged.
    And The errorObserver receives only the delete error.
    And reset rejects with the delete error.

  Scenario: reset rejects with the save error as processed by the persistor wrapError.
    Given A store with a persistor that fails to save the initial-state.
    And The persistor wrapError wraps the save error in another error.
    When We call reset.
    Then reset rejects with the wrapped error.

  Scenario: reset rejects with the original error when wrapError returns null for the initial save.
    Given A store with a persistor that fails to save the initial-state.
    And The persistor wrapError returns null.
    When We call reset.
    Then reset rejects and the store state is the initial-state.
    And The errorObserver receives the original error.

  Scenario: reset does not reject when deleteState reports an error with addError instead of throwing.
    Given A store with a persistor whose deleteState adds an error with addError, and does not throw.
    When We call reset.
    Then reset resolves, and the store state is the initial-state.
    And The errorObserver got the added error.
