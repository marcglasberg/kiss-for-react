Feature: Clear internal action props

  Scenario: After a reset, fresh actions run again.
    Given An action with fresh, that was dispatched, and whose data is still fresh.
    When The store resets.
    And The action with fresh is dispatched again.
    Then It runs again, even though its fresh period has not ended.

  Scenario: After a reset, throttled actions run again.
    Given An action with throttle, that was dispatched, and whose throttle period has not ended.
    When The store resets.
    And The action with throttle is dispatched again.
    Then It runs again.

  Scenario: Shutting down the store stops the debounced actions that are waiting.
    Given An action with debounce, that was dispatched, and is waiting for its debounce period.
    When The store shuts down.
    Then The action finishes right away, without running its reducer.
    And It does not fail.

  Scenario: Shutting down the store stops all polling.
    Given An action that is polling.
    When The store shuts down.
    Then No more polling ticks are dispatched.

  Scenario: Shutting down the store discards the actions waiting in sequential queues.
    Given A sequential action that is running, and two sequential actions waiting behind it.
    When The store shuts down.
    Then The waiting actions are discarded, without running.
    And The running action cannot apply its result, and new actions are ignored.

  Scenario: Shutdown invalidates a running nonReentrant action.
    Given A nonReentrant action that is running.
    When The store shuts down.
    And The same action is dispatched again, while the first is still running.
    Then The second dispatch is still aborted.

  Scenario Outline: Shutting down the store aborts an action that is waiting to retry.
    Given An action that keeps retrying, with {Feature}.
    And It is waiting to retry, because {Reason}.
    When The store shuts down.
    Then The action stops retrying right away, without waiting for the retry delay.
    And It is aborted: it does not count as failed, and its dispatchAndWait resolves.
    And It is no longer in progress.
    Examples: 
      | Feature                            | Reason               |
      | retry = { maxRetries: -1 }         | it failed            |
      | retry = { maxRetries: 3 }          | it failed            |
      | unlimitedRetryCheckInternet = true | it failed            |
      | unlimitedRetryCheckInternet = true | there is no internet |

  Scenario: An attempt that is running when the store shuts down is not retried if it fails.
    Given An action with "retry = { maxRetries: -1 }", that fails after 1000 millis.
    And It is running an attempt.
    When The store shuts down, and then the attempt fails.
    Then The action is aborted, without retrying.

  Scenario Outline: The last attempt, if running when the store shuts down, is aborted if it fails.
    Given An action with "retry = { initialDelay: 100, maxRetries: {Max retries} }", whose attempts fail after 1000 millis.
    And It is running its last attempt.
    When The store shuts down, and then the attempt fails.
    Then The action is aborted: it does not count as failed, and its dispatchAndWait resolves.
    Examples: 
      | Max retries |
      | 0           |
      | 1           |

  Scenario: An attempt that is running when the store shuts down cannot change the state even if it succeeds.
    Given An action with "retry = { maxRetries: -1 }", that takes 1000 millis to succeed.
    And It is running an attempt.
    When The store shuts down, and then the attempt succeeds.
    Then The store ignores the result and the action finishes as aborted.

  Scenario: After a reset, an action that was blocked by a retrying action runs, and retries as usual.
    Given An action with "unlimitedRetryCheckInternet = true", waiting to retry because there is no internet.
    And While it retries, another dispatch of the same action is aborted, since it is non-reentrant.
    When The store resets.
    And The same action is dispatched again.
    Then The new action runs, and retries as usual until there is internet.
    And The old action does not run anymore.

  Scenario: Shutting down the store aborts an optimistic command that is waiting to retry.
    Given An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".
    And Its server call failed, and it is waiting to retry.
    When The store shuts down.
    Then The command stops retrying right away, without waiting for the retry delay.
    And It is aborted: it does not count as failed, and its dispatchAndWait resolves.
    And It does not roll back the optimistic value, and does not reload.
    And The server call does not run again.

  Scenario: An optimistic command whose server call is running when the store shuts down is not retried if it fails.
    Given An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".
    And Its server call is running, and will fail after 1000 millis.
    When The store shuts down, and then the server call fails.
    Then The command is aborted, without retrying.
    And It does not roll back the optimistic value, and does not reload.

  Scenario: An optimistic command whose server call is running when the store shuts down ignores a successful server response.
    Given An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".
    And Its server call is running, and will succeed after 1000 millis, with a response.
    When The store shuts down, and then the server call succeeds.
    Then The optimistic value stays in memory and the command finishes as aborted.

  Scenario Outline: An optimistic command whose last server call is running when the store shuts down is aborted if it fails.
    Given An optimistic command with "retry = { initialDelay: 1000, maxRetries: {Max retries} }".
    And Its last server call is running, and will fail after 1000 millis.
    When The store shuts down, and then the server call fails.
    Then The command is aborted: it does not count as failed.
    And It does not roll back the optimistic value, and does not reload.
    Examples: 
      | Max retries |
      | 0           |
      | 1           |

  Scenario: Shutting down the store aborts an optimistic command that is waiting to retry.
    Given An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }".
    And Its server call failed, and it is waiting to retry.
    When The store is shut down.
    Then The command is aborted right away, without retrying.
    And It does not roll back the optimistic value.

  Scenario: An optimistic command dispatched after a reset retries as usual.
    Given An optimistic command with "retry = { initialDelay: 1000, maxRetries: 3 }", waiting to retry.
    And The store reset, which aborted it.
    When The same command is dispatched again, and its server call always fails.
    Then The new command is not aborted, since the old one released its key.
    And It retries 3 times, and then fails, rolling back the optimistic value.

  Scenario: An action dispatched after a reset still fails normally on its last attempt.
    Given The store reset.
    And Then, an action with "retry = { initialDelay: 100, maxRetries: 1 }", whose attempts always fail, is dispatched.
    When Its last attempt fails.
    Then The action fails, and is not aborted.
