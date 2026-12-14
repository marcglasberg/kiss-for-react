Feature: ClassPersistor class names

  Scenario: A class with a typeName is saved under its typeName.
    Given A state class with a static typeName that differs from its class name.
    When The state is saved by the ClassPersistor, and then read back.
    Then The saved text uses the typeName.
    And The state read back is an instance of the same class.

  Scenario: Two classes with the same minified name are read back as the right classes, when both have a typeName.
    Given Two different state classes, both named "e", as a minifier would name them.
    And Each one has its own typeName.
    When The state is saved by the ClassPersistor, and then read back.
    Then Each object is read back as an instance of its own class.

  Scenario Outline: ClassPersistor rejects a missing typeName in every build.
    Given A class named <Name> with no typeName.
    When The app creates a ClassPersistor.
    Then A StoreException identifies the class and explains how to add typeName.
    Examples: 
      | Name     |
      | TodoItem |
      | myState  |
      | e        |

  Scenario: A reserved typeName cannot be used for a custom class.
    Given A class whose typeName starts with @.
    When The app creates a ClassPersistor.
    Then The persistor reports the invalid name before saving anything.

  Scenario: PagedList preserves the storage format of Pages.
    Given A list with one loaded page.
    When The app saves the state and reads it using PagedList.
    Then The stored type is still Pages and the restored list retains its data.

  Scenario Outline: A built-in class may be listed, also when class names are minified.
    Given The listed classes are a state class with a typeName, and the built-in <Builtin>.
    When The ClassPersistor is created.
    And A state with a <Builtin> is saved by the ClassPersistor, and then read back.
    Then Creating the ClassPersistor does not throw.
    And The <Builtin> is read back.
    Examples: 
      | Builtin |
      | Date    |
      | Map     |

  Scenario: A subclass does not inherit the typeName of its parent class.
    Given A state class with a typeName.
    And A subclass of it with no typeName of its own.
    When The ClassPersistor is created with both classes.
    Then It throws a StoreException, because the subclass has no typeName.

  Scenario: A subclass without a typeName is saved under its own class name.
    Given A state class with a typeName.
    And A subclass of it with no typeName of its own.
    When The app uses Serializer directly.
    Then The serializer restores the subclass using its JavaScript name.

  Scenario: The ClassPersistor throws when two classes are saved under the same name.
    Given Two different state classes that end up with the same name.
    When The ClassPersistor is created with both classes.
    Then It throws a StoreException that names the duplicated name.

  Scenario: Listing the same class twice is not a problem.
    Given A state class listed twice.
    When The ClassPersistor is created.
    Then It does not throw.

  Scenario: The ClassPersistor throws when a typeName is not a non-empty string.
    Given A state class whose typeName is an empty string.
    When The ClassPersistor is created.
    Then It throws a StoreException.

  Scenario: A nested class missing from the list cannot be saved under an unstable name.
    Given A state containing an unlisted class without a typeName.
    When The app saves the state.
    Then The save fails before overwriting existing data.

  Scenario: A class can switch between a static name and a named decorator without losing saved data.
    Given A nested item saved with a static name and a replacement class with the same decorator name.
    When The new class reads the saved item and saves it again.
    Then Both versions restore the right class and the same value.

  Scenario: The saved names must be unique across decorators and static fields.
    Given Two classes that specify the same saved name in different ways.
    When The app creates a ClassPersistor with both classes.
    Then A StoreException identifies the duplicate name.

  Scenario: A named decorator supplies a name without registering the class.
    Given A class with a saved name different from its JavaScript name.
    When Serializer reads its data without and then with the class.
    Then The saved name is stable and the class must still be supplied or registered.

  Scenario: Each subclass needs its own saved name even if the parent has a named decorator.
    Given A parent with a named decorator, a bare subclass and a named subclass.
    When ClassPersistor checks the classes.
    Then The bare subclass has no saved name and the named subclass can be restored.
