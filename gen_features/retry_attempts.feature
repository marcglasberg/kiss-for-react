Feature: Retry attempts

  Scenario: The retry number changes when the wait for each retry starts.
    Given An action that fails twice and succeeds on its second retry.
    When The action runs without changing the state until it succeeds.
    Then The retry number is 0 at first, then 1 and 2 during the waits and retries.
    And It returns to 0 when the action succeeds.

  Scenario: Concurrent actions report the highest retry number within the requested scope.
    Given One user needs two retries and another needs one slower retry.
    When Both loads run and the first user finishes before the second.
    Then The overall retry number drops from 2 to 1 and then to 0.
    And Each scope reports only its own retries, including those of subclasses.

  Scenario Outline: A failure only counts if the action will retry.
    Given An action that stops because of {Reason}.
    When The first attempt fails.
    Then The retry number stays at 0 even while the action processes the error.
    Examples: 
      | Reason                 |
      | no retry configuration |
      | maxRetries             |
      | shouldRetry            |

  Scenario: Retries while offline count only for the action that needs the connection.
    Given An action that retries until it has internet and an unrelated action without retry.
    When Both actions run while the app is offline.
    Then Only the action waiting for internet reports a retry.
    And Its retry number returns to 0 after it reconnects and succeeds.

  Scenario: An optimistic command stops reporting retries after the last failure.
    Given An optimistic command with one retry that always fails.
    When The command retries and rolls back the optimistic update.
    Then The retry number stays at 1 through rollback and returns to 0 on completion.

  Scenario Outline: Stopping a function action clears its retry number.
    Given A function action waiting for a retry.
    When The wait ends because of {Event}.
    Then The retry number returns to 0.
    Examples: 
      | Event    |
      | abort    |
      | reset    |
      | shutdown |

  Scenario: The retry number updates after hydration.
    Given A live store waiting for a retry.
    When The server renders a component that reads the retry number.
    Then The server reports 0 while the live store reports 1.
    And The client picks up the retry and its completion without a hydration error.
