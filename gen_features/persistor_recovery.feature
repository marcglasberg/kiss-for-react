Feature: Persistor recovery

  Scenario: The store saves a recovered state before it becomes ready.
    Given Reading fails and the persistor can restore a backup.
    When The store starts and the backup takes time to save.
    Then The store waits for the save, uses the backup and reports no read error.
    And The next change is saved relative to the recovered state.

  Scenario: A ClassPersistor can replace invalid JSON with a backup.
    Given The saved data cannot be deserialized.
    When The app recovers a backup and then starts again.
    Then The next startup reads the repaired data without another recovery.

  Scenario: A successful recovery can still notify the user.
    Given The persistor adds a UserException while restoring a backup.
    When The store becomes ready.
    Then Only the notification is reported.

  Scenario: Recovery runs only when the initial read throws.
    Given The persistor returns a saved state or null.
    When The store starts.
    Then Neither a successful read nor a first launch triggers recovery.

  Scenario Outline: The store falls back to its initial state when recovery fails.
    Given Reading fails and recovery <result>.
    When The store starts.
    Then It reports the errors, deletes the saved data and saves the initial state.
    Examples: 
      | result       |
      | returns null |
      | throws       |

  Scenario: A failed save does not discard a recovered state.
    Given The persistor restores a backup but cannot save it.
    When The store becomes ready.
    Then The recovered state is available and only the save error is reported.
    And The next change saves the entire state.

  Scenario: Shutdown during recovery prevents late writes or deletion.
    Given Recovery is still in progress.
    When The store shuts down before recovery returns a state or null.
    Then The store does not apply, save or delete anything.
