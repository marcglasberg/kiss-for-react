Feature: Function actions with an application state type

  Scenario: Other overridden callbacks need a return annotation when their result depends on custom members.
    Given The public API fixture with one additional callback returning a custom member.
    When Each callback is compiled independently with and without its return annotation.
    Then The unannotated callback exposes the inference cycle and the annotated callback preserves exact member types.

  Scenario: Direct and configured creators preserve the same checked members and callback arguments.
    Given The public API fixture using each creator, including self references and custom helpers.
    When The compiler inspects receivers, members, parameters, and emitted declarations.
    Then Both forms retain exact types and removing a configured factory annotation preserves inference.

  Scenario: Action type references preserve mixed readonly arrays, mock instances, and reserved names.
    Given Factories and classes used through the actual package exports.
    When The compiler inspects mock parameters and rejects protected tool replacements.
    Then Class constructor data remains inferred, factory callbacks receive KissAction, and reserved definitions fail.

  Scenario: Callback return annotations preserve custom members.
    Given Configured actions with custom members and lifecycle callbacks.
    When Each additional callback return annotation is removed separately, while reducers and getters remain annotated.
    Then The positive control is fully typed and the three circular callbacks produce compiler errors.
    And The reducer wrapper continues to infer its return without an annotation.

  Scenario: One configured state type supports typed custom members when lifecycle and getter return types are annotated.
    Given One createAction function shared by factories with required, optional, default, and rest arguments.
    And Custom fields, helper methods, accessors, and factory self-references in those actions.
    When The actions are compiled in strict mode and their inferred member types are inspected.
    Then Fields, helper return values, accessors, and factory results retain their exact types.
    And No contextual action receiver is untyped.

  Scenario: Callback arguments retain their existing action types without argument annotations.
    Given State callbacks, retry callbacks, reducer wrappers, an accessor setter, and nested arrow callbacks.
    When The compiler infers each parameter type from the configured action definition.
    Then State, retry errors, attempt numbers, reducer functions, and custom array elements have exact types.

  Scenario: Incorrect custom-member uses and factory arguments are rejected at their use sites.
    Given The valid configured actions with incorrect assignments, calls, and protected-member accesses added.
    When The compiler checks the program with and without expected-error directives.
    Then Each incorrect use produces an error and the valid surrounding program produces no errors.

  Scenario: Invalid definitions and lifecycle signatures are rejected.
    Given A configured createAction and definitions with invalid required members, callbacks, or feature settings.
    When Each invalid definition is checked against the existing KissAction signatures.
    Then Missing members, invalid returns, incorrect callback arguments, and invalid feature values produce errors.

  Scenario: Generic tools and wait overloads keep their exact return types.
    Given A custom helper that uses generic store props, dispatch conditions, and both wait overloads.
    When The helper is compiled and the types of its calls are inspected.
    Then The wait without a timeout handler is non-nullable and the wait with a handler is nullable.

  Scenario: Unannotated custom getters can silently lose their types even when strict compilation succeeds.
    Given The configured actions with return annotations removed only from custom getters.
    When The compiler checks the getter types and an incorrect setter assignment.
    Then Compilation succeeds but the getter and setter use an untyped value and the incorrect assignment is accepted.

  Scenario: Missing lifecycle return annotations cause circular inference and missing-member errors.
    Given The configured actions that compile with return annotations and inferred custom helper types.
    When The annotations on reduce and other lifecycle methods are removed.
    Then The compiler reports missing custom members and circular factory return inference.

  Scenario: A configured action needs a reducer return annotation to infer a custom helper.
    Given An application-configured factory with one number field, one inferred helper, and a reducer.
    When The action is compiled before and after annotating only the reducer return type.
    Then The unannotated reducer fails, while the annotated reducer preserves the inferred helper and factory types.

  Scenario: The synchronous after contract needs lint enforcement for async methods.
    Given An action with an async after method assigned to the existing void-returning callback type.
    When The action is checked by TypeScript in strict mode.
    Then TypeScript accepts the async method, so compilation alone does not enforce synchronous after methods.

  Scenario: Both creators preserve custom-member and callback types in emitted package declarations.
    Given The public package declarations emitted with stripInternal enabled.
    When Configured and direct actions are compiled against those declarations.
    Then Custom-member inference and callback parameter types remain unchanged.
