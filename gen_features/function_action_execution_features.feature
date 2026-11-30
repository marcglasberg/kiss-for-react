Feature: Function action execution features

  Scenario: Function actions use the existing retry pipeline and preserve local variables between attempts.
    Given An action that checks the internet, fails once, and decides whether to retry through this.
    When The same factory is dispatched twice.
    Then Each instance starts its own local counter, retries once, and keeps lifecycle order.

  Scenario Outline: Function actions keep the existing keyed concurrency and freshness behavior for {Feature}.
    Given Two overlapping actions with the same key and an independent store.
    When Both actions are dispatched and their work finishes.
    Then Only the results allowed by the selected feature change state, and another store has independent locks.
    Examples: 
      | Feature      | Expected |
      | nonReentrant | 1        |
      | ignoreOld    | 2        |
      | throttle     | 1        |
      | fresh        | 1        |
      | sequential   | 3        |

  Scenario: Debouncing function actions runs only the final request with its own captured arguments.
    Given Two actions of the same factory dispatched inside the debounce interval.
    When The debounce timer expires.
    Then Only the second request runs and uses its own value.

  Scenario: Polling function actions creates fresh instances, respects focus and connectivity, and stops on disposal.
    Given A function action with an annotated polling factory and a fixed interval.
    When Polling is started, paused by focus and connectivity, restarted, stopped, and disposed.
    Then Every run uses a fresh action and the store controls all polling timers.

  Scenario: Logout prevents an old function action from dispatching stale child work.
    Given A parent action waiting for a request and a stored resource with cleanup.
    When The store logs out before the parent request finishes and then disposes its resources.
    Then Neither the old result nor child work changes the new session state, and resources are released.

  Scenario: Cancellation interrupts unlimited retries and internet checks preserve their normal failure behavior.
    Given An action with unlimited retry and an action whose internet check fails.
    When The retrying action is cancelled and the offline action is dispatched.
    Then Retry stops without a state update and the existing internet exception is recorded.
