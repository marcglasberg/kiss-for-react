Feature: Lint state styles

  Scenario Outline: Projects can require either class state or plain object state at each root state use.
    Given A class state and a plain object state used by stores and actions.
    When The selected state style rule checks the root state.
    Then Only the other state style receives warnings, without conversion fixes.
    Examples: 
      | Types |
      | false |
      | true  |

  Scenario Outline: Inferred states and local type aliases receive the same style checks as explicit state types.
    Given Namespace imports, object values, class instances, and aliases in the same file.
    When The rules check store creation without explicit type arguments.
    Then Each store with the other state style receives one warning.
    Examples: 
      | Types |
      | false |
      | true  |

  Scenario: Type information resolves state imported from another file and state returned by a factory.
    Given An imported class and an imported plain object type with a state factory.
    When The rules check the stores with and without type information.
    Then Imported state styles are checked only when type information identifies them.

  Scenario Outline: State style rules leave nested values, unrelated APIs, and unknown state styles alone.
    Given Nested classes and objects, primitive and array states, a generic state, and unrelated stores.
    When Both state style rules check the code.
    Then Only the root application state style is considered.
    Examples: 
      | Types |
      | false |
      | true  |

  Scenario: The recommended configuration selects class state and leaves plain object state opt-in.
    Given The plugin exports both state style rules.
    When A project reads the recommended configuration.
    Then Class state is enabled as a warning and plain object state is not enabled.
