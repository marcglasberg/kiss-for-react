Feature: persistAndPausePersistor during reset

  Scenario: After persistAndPausePersistor is called during reset, the persistor stays paused after reset.
    Given A store with a persistor.
    And persistAndPausePersistor was called while reset was running.
    When reset finishes, and then the state changes.
    Then The new state is not saved, since the persistor is paused.
    And When persistAndPausePersistor is called again, the new state is saved.

  Scenario: A second reset cannot interrupt an initial save but can run after it finishes.
    Given A store with a persistor writing the first initial state.
    When A second reset runs before the save completes.
    Then The second reset rejects without deleting the first state.
    And A later reset replaces and saves the state normally.
