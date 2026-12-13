Feature: LogOut with no time to wait for running actions

  Scenario: A reset can finish while an earlier action is still running.
    Given An action that never completes.
    When The app resets the store.
    Then The new state is available and the store no longer waits for the old action.

  Scenario: A logout action can await reset without waiting for itself.
    Given A logout action that returns null immediately after reset.
    When The caller waits for the logout action.
    Then The store installs the initial state and marks the logout action as aborted.
