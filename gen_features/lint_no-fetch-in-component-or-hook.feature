Feature: Lint: no-fetch-in-component-or-hook

  Scenario: Teams can opt in to keeping network requests out of components and hooks.
    Given A project using the recommended config.
    When The project enables the rule explicitly.
    Then The rule is available but off by default.

  Scenario: Requests in effects and event handlers are still part of the component.
    Given A component without any Kiss imports and a custom hook that returns a callback.
    When They fetch data directly, in an effect, and in callbacks.
    Then Each request is reported once, with or without type information.

  Scenario: React wrappers and class components can also make direct requests.
    Given Components using memo, forwardRef, Component and PureComponent.
    When They use fetch in callbacks or lifecycle methods.
    Then The requests are reported.

  Scenario: Axios requests include calls through a local client.
    Given An Axios import under another name and a client created with it.
    When A custom hook sends requests and uses a utility method.
    Then Only the requests are reported.

  Scenario: Network calls in actions and services are allowed.
    Given A service, a class action and a function action that fetch data.
    When A component dispatches an action and uses an effect to focus an input.
    Then There are no warnings.

  Scenario: A component dispatches an inline action instead of sending the request itself.
    Given A component containing a local class action and a configured function action.
    When The actions and a separate event handler all use fetch.
    Then Only the request in the event handler is reported.

  Scenario: Unrelated functions with the same names are allowed.
    Given Local parameters, an unrelated import and an ordinary object with a fetch method.
    When A hook calls those functions.
    Then There are no warnings.
