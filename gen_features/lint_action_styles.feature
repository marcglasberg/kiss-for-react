Feature: Lint action styles

  Scenario Outline: Class style reports each function action at its name and leaves class actions alone.
    Given Direct and configured creators, renamed imports, namespace imports, and local aliases.
    When The class style rule checks arrow functions, function declarations, and function expressions.
    Then Each function action has one warning and no conversion fix or suggestion.
    Examples: 
      | Types |
      | false |
      | true  |

  Scenario: A factory with several action definitions receives only one style warning.
    Given One factory returns a different action definition for each branch.
    When The class style rule checks the factory and its repeated uses.
    Then Only the factory name receives a warning.

  Scenario: Type information follows configured helpers and direct creators through application exports.
    Given An application module exports a configured helper and re-exports the direct Kiss creator.
    When The class style rule checks factories using named and namespace imports from a second module.
    Then The factories are reported only when the imported origins can be established.

  Scenario Outline: Function style reports concrete classes that directly extend the Kiss action class.
    Given Named and namespace imports, a constant alias, and named and anonymous class expressions.
    When The function style rule checks the action definitions.
    Then Each concrete action is reported once at its name without a conversion fix or suggestion.
    Examples: 
      | Types |
      | false |
      | true  |

  Scenario: Custom inheritance and abstract action classes keep their class definitions.
    Given Abstract and concrete custom bases, subclasses, and an imported base with shared behavior.
    When The function style rule checks the classes with and without type information.
    Then Only the concrete class that directly extends KissAction receives a warning.

  Scenario: Re-exporting KissAction does not make it a custom base class.
    Given Application modules re-export KissAction and an unrelated class with the same name.
    When The function style rule resolves named and namespace imports with type information.
    Then Only actions extending the actual Kiss export receive warnings.

  Scenario Outline: Specialized Kiss actions and their descendants keep their class definitions.
    Given Each specialized action is imported under an alias and subclassed directly and indirectly.
    When The function style rule checks the specialized classes.
    Then No specialized action receives a style warning, including imported subclasses.
    Examples: 
      | Types |
      | false |
      | true  |

  Scenario: Unrelated names, state classes, and unknown bases do not select an action style.
    Given Unrelated creators and classes, shadowed Kiss imports, and an unresolved base.
    When Both style rules check the code separately.
    Then Neither rule reports an unrelated definition or guesses the missing base type.

  Scenario: Action uses and factories of existing class instances do not define a new action style.
    Given Imported actions used by dispatch, hooks, class instance factories, and re-exports.
    When Both style rules check the action uses separately.
    Then Neither rule reports an action use or an import.

  Scenario: Function style accepts function actions and class style accepts class actions.
    Given One valid definition of each action style.
    When Each definition is checked with its matching style rule.
    Then Both definitions pass.

  Scenario: The recommended configuration selects class style and exposes function style as an option.
    Given The plugin exports its rules and recommended configuration.
    When A project reads the style rule settings.
    Then Both rules exist, only class style is enabled, and neither rule provides conversion fixes.
