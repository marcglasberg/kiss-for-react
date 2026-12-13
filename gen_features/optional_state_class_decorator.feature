Feature: Optional state class decorator

  Scenario: The state class decorator preserves the class and its instances.
    Given A class with constructor arguments, a static member, and a method.
    When The class is annotated and an instance is used as store state.
    Then The constructor, members, and state instance are preserved without freezing the instance.

  Scenario: The decorator preserves behavior with modern and legacy decorator compilation.
    Given An annotated class compiled with modern decorators and with experimentalDecorators.
    When Each compiled class is instantiated.
    Then Both instances retain their constructor arguments and methods.

  Scenario: The named decorator works with modern and legacy decorators.
    Given A class with a saved name and subclasses that specify their own names.
    When The compiler uses either decorator format.
    Then Each class keeps its own name and its methods, including when both names match.

  Scenario: Different names for the same class are rejected in both decorator formats.
    Given A class with different names in the decorator and the static field.
    When The class is defined.
    Then A StoreException identifies the class and both names.

  Scenario: The decorator rejects invalid saved names.
    Given An empty name, a reserved name or a value that is not a string.
    When The class is defined.
    Then Kiss throws a StoreException.
