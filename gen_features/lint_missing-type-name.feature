Feature: Lint: missing-type-name

  Scenario Outline: The optional rule checks the state and its nested classes independently of decorators.
    Given An annotated state with a list of items and an unrelated service.
    When The project enables the rule.
    Then Only state classes without their own saved name are reported.
    Examples: 
      | Types |
      | true  |
      | false |

  Scenario: The store identifies a nested class in a different file.
    Given A Store<AppState> with an array of items declared in another file.
    When The item file is linted with type information.
    Then The rule reports the missing typeName even without decorators.

  Scenario: Only a usable static name satisfies the rule.
    Given Classes with instance fields, invalid names, a stable name and a static getter.
    When The classes are linted.
    Then Only classes with a missing or invalid name get a warning.

  Scenario Outline: A named Kiss decorator supplies the saved name.
    Given Classes with named, bare and unrelated decorators and a nested class.
    When The rule checks the classes with or without type information.
    Then It accepts either source of a name and reports missing, invalid and conflicting names.
    Examples: 
      | Types |
      | true  |
      | false |
