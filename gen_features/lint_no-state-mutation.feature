Feature: Lint: no-state-mutation

  Scenario Outline: A state method can change temporary values returned by its getters.
    Given A class stores a list and exposes a new list and a new object through getters.
    When A method edits the temporary values and the stored list.
    Then Only the change to the stored list is reported, with or without type information.
    Examples: 
      | Types |
      | true  |
      | false |

  Scenario: Ambiguous method calls are allowed when the receiver could be a temporary or a custom object.
    Given A state class has a private getter, an unknown list implementation and a stored date.
    When A method edits a temporary date, calls sort on the list and changes the saved date.
    Then Only the write to the stored date is reported with type information.

  Scenario: A getter in another file can return a temporary date.
    Given A state has a stored date and a getter that can return a copy.
    When A reducer and a selector change dates, directly and through local variables.
    Then Only changes to the stored date are reported.

  Scenario: Destructuring can create local copies and fallback values.
    Given A state has a list, a counter and an optional date.
    When A state method changes rest copies, a fallback date and a stored element.
    Then Only the change to the stored element is reported.

  Scenario: Unrelated callbacks and fresh iteration results can be modified.
    Given An application has its own waitCondition and a state map.
    When Code changes a temporary callback argument, a map entry pair and a stored value.
    Then Only the change to the stored value is reported.

  Scenario: Changing dates and URL parameters in the state is an error even when freezing cannot prevent it.
    Given An action reads dates and a URL from the current and initial states.
    When The action changes the dates and the URL parameters.
    Then With type information, the rule reports each change and ignores reads.

  Scenario: Writing to binary data shared with the state is an error.
    Given The state contains typed arrays, buffers and a data view.
    When A selector writes to the data directly or through a shared view.
    Then The rule reports the writes and ignores changes to copies.

  Scenario: Changes through map and set callbacks also affect the state.
    Given The state contains dates in maps and sets, including a weak map.
    When A state method changes the collection entries or inserts missing keys.
    Then The rule reports changes to keys, values and the collections themselves.

  Scenario: A callback can change a local copy after reading a date from the state.
    Given A map holds dates and a weak set tracks objects in the state.
    When A callback modifies the original date and then a copy assigned to the same parameter.
    Then The rule reports only the original date change and the write to the weak set.

  Scenario: Atomic writes to a shared state array are errors, but atomic reads are allowed.
    Given A state has an integer array backed by shared memory.
    When An action uses Atomics to read, write and notify, and also writes to a copy.
    Then Only the two writes to the state are reported.

  Scenario: Copies and unrelated methods with the same names are allowed.
    Given A state has a date, a URL and immutable objects with methods named like built-in mutators.
    When An action changes copies, reads state and calls the immutable methods.
    Then The rule reports no changes to the state, with or without type information.

  Scenario Outline: Changing this.state in place in an action is an error.
    Given An action whose reducer changes this.state in place.
    When The code is linted, with or without type information.
    Then There is an error.
    Examples: 
      | Type information | Code                                     | Error                                   |
      | true             | this.state.count = 5;                    | this.state.count                        |
      | false            | this.state.count += 5;                   | this.state.count                        |
      | true             | this.state.count++;                      | this.state.count++                      |
      | false            | this.state.items[0].done = true;         | this.state.items[0].done                |
      | true             | delete (this.state as any).count;        | delete (this.state as any).count        |
      | false            | Object.assign(this.state, { count: 1 }); | Object.assign(this.state, { count: 1 }) |
      | true             | this.state.items.push(new Item('a'));    | this.state.items.push                   |
      | false            | this.state.items.splice(0, 1);           | this.state.items.splice                 |
      | true             | this.state.tags.add('a');                | this.state.tags.add                     |
      | true             | this.state.byId.delete('a');             | this.state.byId.delete                  |
      | true             | this.initialState.items.pop();           | this.initialState.items.pop             |

  Scenario: The message of a mutating method names it, and suggests the method that returns a new array.
    Given A selector that sorts the state array in place, and uses the result.
    When The code is linted with type information.
    Then There is an error that says to use toSorted.
    And The suggestion replaces sort with toSorted.

  Scenario Outline: Changing the state parameter of selectors, conditions and update functions is an error.
    Given A function that gets the state, and changes it in place.
    When The code is linted, with or without type information.
    Then There is an error.
    Examples: 
      | Type information | Code                                                                                                        |
      | true             | useSelect((state: State) => state.items.reverse())                                                          |
      | false            | useObject((state: State) => ({ items: state.items.sort() }))                                                |
      | true             | store.waitCondition((state) => { state.count = 1; return true; }, { timeoutMillis: 100 })                   |
      | false            | store.dispatchWhen(new Increment(), (state) => state.items.push(new Item('a')) > 0, { timeoutMillis: 100 }) |
      | true             | dispatchWhen(new Increment(), (state: State) => { state.count++; return true; }, { timeoutMillis: 100 })    |
      | false            | store.dispatch(new UpdateStateAction((state: State) => { state.count = 0; return state; }))                 |
      | true             | useSelect(({ items }: State) => items.pop())                                                                |

  Scenario Outline: Changing the state parameter of the function returned by an async reducer is an error.
    Given An async reducer that returns a function that changes its state parameter.
    When The code is linted, with or without type information.
    Then There is an error.
    Examples: 
      | Type information |
      | true             |
      | false            |

  Scenario Outline: With type information, variables that hold parts of the state are followed.
    Given An action that reads parts of the state into variables, and changes them.
    When The code is linted with and without type information.
    Then With type information, there is an error.
    And Without type information, there is no error.
    Examples: 
      | Code                                                               |
      | const items = this.state.items; items.push(new Item('a'));         |
      | const { items } = this.state; items.length = 0;                    |
      | for (const item of this.state.items) item.done = true;             |
      | this.state.items.forEach((item) => { item.done = true; });         |
      | const item = this.state.byId.get('a'); if (item) item.done = true; |
      | this.state.items.at(0)!.done = true;                               |

  Scenario Outline: Changing the state from useAllState, or from useSelect, in a component is an error.
    Given A component that changes the state it got from useAllState or useSelect.
    When The code is linted, with or without type information.
    Then There is an error.
    Examples: 
      | Type information | Hook                                                    | Code                             |
      | true             | const state = useAllState<State>();                     | state.items.push(new Item(text)) |
      | false            | const items = useSelect((state: State) => state.items); | items.push(new Item(text))       |

  Scenario: With type information, changing store.state is an error.
    Given A function that pushes to store.state.items.
    When The code is linted with type information.
    Then There is an error.

  Scenario Outline: Creating a new state, and changing new objects, is fine.
    Given An action that creates new arrays and objects, changes them, and returns a new state.
    And It calls methods of the state class named add and set, which return a new state.
    And It sorts a copy of the state array.
    When The code is linted, with or without type information.
    Then There are no errors.
    Examples: 
      | Type information |
      | true             |
      | false            |

  Scenario: With type information, methods of classes that are not arrays, maps or sets are fine.
    Given A state class with a list class, whose push and sort methods return a new list.
    And An action that calls them on the state.
    When The code is linted with type information.
    Then There are no errors.

  Scenario: this.state outside actions is not reported.
    Given A class that is not an action, which changes its own state field.
    When The code is linted.
    Then There are no errors.

  Scenario Outline: Without type information, the methods of maps and sets are not reported.
    Given An action that calls add on a set of the state, and add on the state itself.
    When The code is linted with and without type information.
    Then With type information, only the add of the set is an error.
    And Without type information, there are no errors, since add may be a method that returns a new state.
    Examples: 
      | Type information |
      | true             |
      | false            |
