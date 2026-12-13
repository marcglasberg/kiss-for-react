Feature: Lint: dependencies-cast-in-action

  Scenario Outline: Classes can specify service types on a base action or on an individual action.
    Given A base action that specifies all three types.
    And One action inherits the types and another declares its own dependencies.
    When The code is linted, with or without type information.
    Then There are no warnings.
    Examples: 
      | Type information |
      | true             |
      | false            |

  Scenario Outline: A cast of store.env, store.deps or store.config in an action is a warning.
    Given An action that casts one of them, with `as` or with the angle-bracket syntax.
    When The code is linted, with or without type information.
    Then The warning explains how to specify the types in a base action or directly in the action.
    Examples: 
      | Type information | Cast                            | Name   |
      | true             | this.store.deps as Dependencies | deps   |
      | false            | this.store.deps as Dependencies | deps   |
      | true             | <Dependencies>this.store.deps   | deps   |
      | false            | <Dependencies>this.store.deps   | deps   |
      | true             | this.store.env as Environment   | env    |
      | false            | this.store.env as Environment   | env    |
      | true             | this.store.config as Config     | config |
      | false            | this.store.config as Config     | config |

  Scenario: A chain of casts is one warning, on the whole chain.
    Given An action that casts store.deps to unknown, and then to the dependencies type.
    When The code is linted.
    Then There is one warning, on the whole chain, which suggests the final type.

  Scenario: A cast inside a callback of the action, or through a variable that holds the store, is a warning too.
    Given An action that casts store.deps inside an arrow function, and through a const that holds the store.
    When The code is linted, with type information.
    Then There is a warning on each cast.

  Scenario Outline: Casts in a base action (an abstract class) are not reported.
    Given An abstract action that casts store.deps in a getter, and in a method.
    When The code is linted, with or without type information.
    Then There are no warnings.
    Examples: 
      | Type information |
      | true             |
      | false            |

  Scenario Outline: Casts outside actions, and casts of other members of the store, are not reported.
    Given A component and a function that cast store.deps, and an action that casts store.state and store.props.
    When The code is linted, with or without type information.
    Then There are no warnings.
    Examples: 
      | Type information |
      | true             |
      | false            |

  Scenario: A cast of the dependencies of an object that is not a store is not reported.
    Given A class with its own `store` field, which is not a Kiss store, whose method casts this.store.deps.
    When The code is linted, with type information.
    Then There are no warnings.

  Scenario: Not reported in tests.
    Given A test file with an action that casts store.deps.
    When The code is linted.
    Then There are no warnings.
