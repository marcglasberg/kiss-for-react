Feature: Lint: copy-missing-constructor-argument

  Scenario Outline: A copy accepts a field but silently resets it to its default.
    Given A state class with a default value for active.
    When The method returns a new state without the argument for active.
    Then TypeScript accepts the call, but the rule warns about active.
    Examples: 
      | Method                                                                                           |
      | copy(changes: Partial<State>) { return new State(changes.name ?? this.name); }                   |
      | copyWith({ name = this.name, active = this.active }: Partial<State>) { return new State(name); } |

  Scenario: One return path omits two fields.
    Given A defaulted field and an optional field.
    When Only one branch of the copy omits the arguments.
    Then One warning identifies both fields on that branch.

  Scenario Outline: The rule only checks clear omissions in copies of state classes.
    Given A constructor with a default value.
    When The copy supplies all arguments or the constructor call is outside the check.
    Then There is no warning.
    Examples: 
      | Method                                                                                      |
      | copy(c: Partial<State>) { return new State(c.name ?? this.name, c.active ?? this.active); } |
      | copy(...args: [string, boolean]) { return new State(...args); }                             |
      | copy(c: Partial<State>) { return Object.assign(new State(this.name), this, c); }            |
      | copy() { const other = new State(this.name); return this; }                                 |
      | copy() { const State = Date; return new State(0); }                                         |
      | static copy() { return new State("Initial"); }                                              |
      | withName(name: string) { return new State(name); }                                          |

  Scenario Outline: Some constructor arguments are outside the scope of the rule.
    Given A constructor with {Parameters}.
    When A copy passes only the name.
    Then There is no warning.
    Examples: 
      | Parameters                                             |
      | readonly name: string, private readonly active = false |
      | readonly name: string, active = false                  |
      | readonly name: string, readonly active: boolean        |
