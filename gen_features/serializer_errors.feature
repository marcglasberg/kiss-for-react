Feature: Serializer errors

  Scenario: Registration rejects conflicting saved names before any data is read.
    Given Two different classes with the same saved name.
    When The app registers both classes together or in separate calls.
    Then A StoreException identifies the name and the failed call registers nothing.

  Scenario: Classes supplied for a single read must have unambiguous names.
    Given Two different classes with the same saved name.
    When Both are supplied for one read or one is already registered.
    Then A StoreException prevents the wrong class from being restored.
    And Supplying the same class more than once is allowed.

  Scenario: The serializer reports unsupported values and unknown types as StoreExceptions.
    Given Values that cannot be saved and saved types that cannot be restored.
    When The app tries to serialize or deserialize them.
    Then Each operation throws a StoreException.
