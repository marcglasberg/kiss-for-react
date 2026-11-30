Feature: Existing class action compatibility

  Scenario: Existing class declarations keep their syntax and checked types throughout the public APIs.
    Given An application base class, constructors, unannotated class methods and accessors, hooks, waits, and generic mocks.
    When The original declaration style is checked in strict TypeScript mode.
    Then The declarations compile, their inferred results retain exact types, and incorrect uses remain errors.

  Scenario: Bound class constructors retain their existing waiting, Suspense, and cancellation behavior.
    Given A normal KissAction subclass with a bound constructor and a pending reducer.
    When The bound constructor is used in status, Suspense, and cancellation calls.
    Then The original class instance is matched without running the constructor during a query.
