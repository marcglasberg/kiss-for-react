Feature: Direct serialization

  Scenario: Nested state classes can be serialized directly and restored with their methods.
    Given A state containing a list of todo items.
    When The public Serializer serializes the state and deserializes it with both classes.
    Then The restored state and todo items have their original values and working methods.
    And The main and server entry points export the same Serializer.
