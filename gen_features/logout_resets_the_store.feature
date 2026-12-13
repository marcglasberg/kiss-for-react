Feature: LogOut resets the store

  Scenario: Reset removes every prop before a fresh action starts, even for JavaScript callers with old options.
    Given A store with a plain value and two subscriptions, and an old option asking to keep props.
    When The app resets the store.
    Then The new action sees empty props and both subscriptions have stopped.
    And The old logout method is absent and the store can reuse the same keys.

  Scenario: A missing reset action is rejected before the store changes.
    Given A store with state and props for the current user.
    When The app omits the action to dispatch after reset.
    Then The store keeps its state and props and accepts more actions.

  Scenario Outline: Reset rejects a missing or null initial state before changing the store.
    Given A signed-in user with persisted data and a subscription.
    When A JavaScript caller supplies [state] as the initial state.
    Then The store keeps the subscription and the saved state and skips the new action.
    Examples: 
      | state    |
      | no value |
      | null     |

  Scenario: An old action cannot hold a lock, start its reducer, or run after() once the store resets.
    Given A non-reentrant action waiting in before, and a pending wait for a state change.
    When The store logs out and runs another instance of the same action.
    Then The wait is aborted immediately and only the new action runs reduce and after.
    And The original dispatch completes as aborted when its own work finishes.

  Scenario: Old action helpers cannot access new props or dispatch children, even from saved callbacks.
    Given An action that saves callbacks to read, write and remove props and dispatch an action.
    When The callbacks run after reset.
    Then Each call throws, the rejected resource is disposed, and the store remains unchanged.

  Scenario: A logout action waits for cleanup and the initial save, then dispatches the reset action.
    Given A store with a resource, a persistor, and a reset action that waits for external work.
    When An action awaits reset and immediately returns null.
    Then The reset action sees a clean store with the initial state already saved.
    And The logout finishes before the reset action finishes, and persistence resumes.

  Scenario: While cleanup is in progress, no application dispatch or second reset can start.
    Given The store is disposing a resource.
    When The app tries to dispatch an action and to start another reset.
    Then Each attempt fails without consuming the action and the original reset succeeds.

  Scenario Outline: A failed logout stops at the failed step and propagates the error through the calling action.
    Given A store where [step] fails.
    When An action awaits reset with a reset action.
    Then The caller receives the failure and the reset action never starts.
    And Other props are cleaned up and new actions can run with persistence paused.
    Examples: 
      | step    |
      | cleanup |
      | delete  |
      | save    |

  Scenario: All store props are removed before cleanup and a failure does not skip other disposals.
    Given Two resources, one of which throws immediately and one that takes time to close.
    When The first disposer checks for the second resource and fails.
    Then It sees no previous props and reset waits for both disposals before rejecting.

  Scenario: An old dialog cannot advance the error queue after reset.
    Given A visible error and a queued error before reset.
    When The store logs out and reports two new errors before the old dialog closes.
    Then Only the new dialogs are shown and the old callback does not advance them.

  Scenario: A reset action must be unused, and the internal state change must bypass application mocks.
    Given A used action, a prop and a mock that ignores UpdateStateAction.
    When The app tries to log out with the used action, then with a new action.
    Then The first attempt changes nothing and the new action runs on the initial state.

  Scenario: A synchronous initialization failure reaches the logout caller once, with persistence resumed.
    Given A reset action that throws in reduce.
    When The logout action awaits reset.
    Then The dispatch rejects with that error and only the new action is recorded as failed.
    And Later state changes are saved.

  Scenario: Logging out discards queued actions and releases the queue for the next user.
    Given Two sequential actions, with the first still waiting for a response.
    When The store logs out and dispatches a new action with the same queue key.
    Then The new action runs before the old request finishes and neither old action runs after.
    And The original dispatchAndWaitAll still waits for the request.

  Scenario: A dispatch cannot start after reset if its mock calls reset.
    Given A mock that starts reset before returning its replacement action.
    When The app dispatches the mocked action.
    Then The replacement never starts and the store has the requested state.
