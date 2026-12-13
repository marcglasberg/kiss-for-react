Feature: Permanent store shutdown

  Scenario: Shutdown saves the latest change without waiting for the throttle.
    Given Two changes waiting to be saved.
    When The app shuts down twice.
    Then The latest state is saved once before resources close.

  Scenario Outline: Shutdown waits for a running write with [policy].
    Given A write in progress and a newer change.
    When The app shuts down and tries to dispatch another action.
    Then No action runs and resources stay open until all requested writes finish.
    Examples: 
      | policy             | latest |
      | default            | 3      |
      | paused persistence | 2      |
      | persist false      | 2      |

  Scenario: Shutdown waits for the initial save without writing twice.
    Given A new store still saving its initial state.
    When The app shuts down before the save finishes.
    Then The store closes resources after the initial save and makes no other write.

  Scenario: Shutdown from a state listener saves the change the listener just saw.
    Given A listener that closes the store as soon as the state changes.
    When An action increments the state.
    Then The store saves the incremented value.

  Scenario: Shutdown preserves an explicit deletion.
    Given The app deleted its saved state and made no further changes.
    When The store shuts down.
    Then The deleted data is not written back.

  Scenario: Shutdown after a failed reset keeps persistence paused.
    Given The previous user has unsaved changes and deletion failed during reset.
    When The store shuts down.
    Then The previous user’s changes are not written back.

  Scenario: A failed final save does not prevent shutdown.
    Given A pending change and a persistor that rejects the save.
    When The store shuts down.
    Then The store reports the failure once and releases its resources.

  Scenario: A response that arrives after shutdown cannot change state or run after.
    Given An action waiting for a response.
    When The store shuts down, then the response arrives.
    Then The action finishes as aborted and the store keeps its last state.

  Scenario: All callers wait for the same cleanup, including a call from a disposer.
    Given A resource that calls shutdown again while it closes.
    When The app requests shutdown twice.
    Then Every call returns the same promise and cleanup runs once.

  Scenario: Shutdown stops new work immediately, even while a resource is closing.
    Given A pending wait and a resource that takes time to close.
    When Shutdown starts and the app tries to dispatch, wait or reset.
    Then The store aborts dispatches and waits and rejects reset without calling application code.

  Scenario Outline: Shutdown during startup prevents a late read from changing memory or storage.
    Given A persistor still reading [result].
    When The app shuts down before the read finishes.
    Then The store keeps its last state and never deletes or writes data.
    Examples: 
      | result         |
      | a saved state  |
      | no saved state |
      | a read error   |

  Scenario: Shutdown prevents a reset from deleting a write that is already in progress.
    Given A persistor saving a change and a reset waiting to delete the saved state.
    When The store shuts down and the write finishes.
    Then The reset fails, the write is kept and the initialization action never starts.

  Scenario: A failing status listener cannot prevent shutdown from closing resources.
    Given A status listener that throws and a store with a resource to close.
    When The store shuts down.
    Then The store reports the error and releases the resource.

  Scenario: Shutdown while checking an action key resolves dispatchAndWait.
    Given An action that shuts down the store while computing its non-reentrant key.
    When The app dispatches the action and waits for its status.
    Then The dispatch is aborted immediately and the reducer never runs.
