Feature: Lint function actions

  Scenario: A return from an unrelated helper does not depend on the action receiver.
    Given A global helper with its own this and a callback that calls that helper with a different receiver.
    When Kiss checks callback return dependencies.
    Then No action return warning is emitted for the unrelated receiver.

  Scenario: Imported reducer annotations cannot conceal the reducer result with any.
    Given External reducers annotated as any or Promise of any.
    When The typed Kiss rule resolves those reducer declarations.
    Then Each unsafe return annotation produces a Kiss warning at the supplied reducer.

  Scenario: Typed Kiss diagnostics catch indirect inference cycles and aliases that conceal any.
    Given A locally configured self-referencing factory and imported aliases of any returns.
    When Kiss inspects the TypeScript program instead of relying only on method spelling.
    Then The action gets an inference warning and each hidden any return gets a Kiss warning without a speculative fix.

  Scenario: Kiss reports return inference risks in every supported overridden callback that returns custom members.
    Given Lifecycle and feature callbacks whose results depend on custom fields or helpers.
    When The Kiss return-type rule runs with and without TypeScript information.
    Then Each unannotated dependent return gets a Kiss warning and a concrete annotation removes it.

  Scenario: Kiss reports dependent lifecycle returns and annotations that hide member types.
    Given Before and error wrappers returning custom helpers, and annotations using any or unknown.
    When The Kiss rule checks those definitions and equivalent classes.
    Then Function action inference risks have Kiss diagnostics and class actions remain unaffected.

  Scenario: Dependency diagnostics for function actions recommend shared functions instead of a base class.
    Given A function action that casts the store dependencies inside its reducer.
    When The dependency rule checks that function definition.
    Then The diagnostic recommends an ordinary shared helper and does not require inheritance.

  Scenario: Factory return warnings follow the creator used by each factory.
    Given Direct and configured creators in one file, including aliases and ordinary functions.
    When The linter checks missing direct returns and redundant configured returns.
    Then Each factory receives the correct warning and member annotations remain required.

  Scenario: Typed factory annotations and creator origins survive imports and re-exports.
    Given Configured and direct creators re-exported through application modules and an imported action type alias.
    When Factories use the imported creators with inferred, annotated, or broad return types.
    Then Only missing direct and verified redundant configured annotations are reported.

  Scenario: A local alias of a factory retains its action identity.
    Given A factory that supplies a const alias of itself as the type member.
    When The definition is checked with and without compiler information.
    Then The alias receives no wrong-factory diagnostic.

  Scenario: Required function action return annotations are warnings in the recommended preset.
    Given Definitions with unannotated reducers, getters, retry decisions, abort decisions, and polling factories.
    When The definitions are linted with and without type information.
    Then Each omission is reported without a speculative fix, while ordinary helpers and setters are not reported.

  Scenario: Annotated definitions keep inference while classes and unrelated objects need no annotations.
    Given A valid function action, a class action, and unrelated functions with the same helper names.
    When Return annotations are checked.
    Then The valid code compiles and no annotation warnings are emitted.

  Scenario: Creators imported from an application configuration module retain their identity.
    Given Renamed and namespace imports, two separate action modules, and an external reducer.
    When The typed linter follows the imported configured creator.
    Then The missing annotation is reported in each action and unrelated imported creators are ignored.

  Scenario: Reducer arrows and external functions need annotations, while asynchronous reducers can use AsyncReducer.
    Given Direct function expressions, arrows, an external reducer, and an annotated async reducer.
    When The annotation rule checks the definition members.
    Then Only the three missing return annotations are reported.

  Scenario: Action definitions reject the wrong factory and lexical this in arrow callbacks.
    Given A wrong type reference, an arrow callback using outer this, and a nested arrow in an ordinary method.
    When The definitions are linted.
    Then The wrong identity and the outer receiver are reported, while the nested arrow is accepted.

  Scenario: Lifecycle and feature rules inspect the configured definition rather than its erased factory result.
    Given Function actions with lifecycle and feature mistakes.
    When Existing rules inspect the same definitions with and without types.
    Then Each applicable mistake is reported on the definition.

  Scenario: Dispatch, status, sequential work, and naming rules recognize function factories.
    Given Factories called directly, a saved instance, and a factory imported from another action module.
    When The existing rules inspect each source of action instances.
    Then Invalid waits and repeated instances are reported, while repeated factory calls create separate actions.
