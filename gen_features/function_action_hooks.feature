Feature: Function action hooks

  Scenario: Status hooks, the dispatcher facade, and Suspense share factory identity before its first invocation.
    Given A rendered component observing an uncalled factory with required arguments.
    When The action starts, finishes with a user exception, and has its exception cleared.
    Then The component suspends while waiting and all status hooks update for the same factory.
