Feature: Freeze state

  Scenario Outline: The store decides whether to freeze state once, when it starts.
    Given NODE_ENV is <Mode> and freezeState is <Option>.
    When The store starts and an action replaces the state after the environment changes.
    Then Both the initial and replacement states have frozen status <Frozen>.
    Examples: 
      | Mode        | Option  | Frozen |
      | development | omitted | true   |
      | production  | omitted | false  |
      | test        | omitted | true   |
      | test        | false   | false  |
      | test        | true    | true   |
      | unknown     | omitted | false  |
      | development | false   | false  |
      | production  | true    | true   |
      | unknown     | true    | true   |

  Scenario Outline: React Native supplies the development flag even without Node.js.
    Given The app has no process global and __DEV__ is <Flag>.
    When The store starts without a freezeState option.
    Then The state has frozen status <Frozen>.
    Examples: 
      | Flag   | Frozen |
      | true   | true   |
      | false  | false  |
      | absent | false  |

  Scenario Outline: A store with freezing disabled does no work to freeze states.
    Given The app is in development and freezeState is <Option>.
    When The store starts and an action replaces the state.
    Then The store neither checks nor freezes either state.
    Examples: 
      | Option          |
      | false           |
      | the string true |

  Scenario: The store freezes the initial state in place before the first action.
    Given A state class contains an array of objects and a reference to itself.
    When The store starts with freezeState enabled.
    Then The original instance, array and items are frozen.

  Scenario: Observers receive frozen states from synchronous and asynchronous actions.
    Given A store with freezeState enabled and a state observer.
    When A synchronous action and then an asynchronous action each return a new state.
    Then Both states and their nested objects are frozen when the observer receives them.

  Scenario: Freezing visits only data properties and stops at already frozen objects.
    Given A state has a getter, hidden and symbol properties, and a shallowly frozen object.
    When The store freezes the state.
    Then The hidden and symbol values are frozen without calling the getter.
    And The contents of the previously frozen object remain untouched.

  Scenario: The store freezes objects in maps and sets and skips nonempty typed arrays.
    Given A map and a set hold objects, and the state also contains binary data.
    When The store starts with freezeState enabled.
    Then The map keys, values and set elements are frozen and the binary data is still available.

  Scenario: The store freezes restored and reset states.
    Given A store with freezeState enabled and a saved state.
    When The store restores the saved state and is later reset.
    Then Both replacement states and their nested objects are frozen.
