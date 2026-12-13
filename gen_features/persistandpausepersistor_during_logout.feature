Feature: persistAndPausePersistor during logout

  Scenario Outline: Pausing persistence during a logout action does not save the previous user’s state.
    Given A store with a persistor, and a state of the previous user that is not saved yet.
    And Saving the initial state takes [Save time] ms.
    When A logout action starts reset and the app calls persistAndPausePersistor during cleanup.
    Then The state of the previous user is never saved.
    And The saved state, and the last persisted state, are the initial-state of reset.
    And When persistAndPausePersistor finishes, the initial-state of reset is already saved.
    Examples: 
      | Save time |
      | 60        |
      | 0         |
