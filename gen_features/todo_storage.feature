Feature: Todo storage

  Scenario Outline: Deleting saved todos preserves other data in the same storage.
    Given The app has saved its state and an unrelated preference.
    When The app deletes the saved state.
    Then The state is gone and the preference remains.
    Examples: 
      | App                |
      | todo-app-example   |
      | todo-app-nextjs    |
      | TodoAppReactNative |
