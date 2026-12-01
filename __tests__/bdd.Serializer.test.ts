import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter } from 'easy-bdd-tool-jest';
import { Serializer } from '../src';
import { Serializer as ServerSerializer } from '../src/server';

reporter(new FeatureFileReporter());

const feature = new Feature('Direct serialization');

Bdd(feature)
  .scenario('Nested state classes can be serialized directly and restored with their methods.')
  .given('A state containing a list of todo items.')
  .when('The public Serializer serializes the state and deserializes it with both classes.')
  .then('The restored state and todo items have their original values and working methods.')
  .and('The main and server entry points export the same Serializer.')
  .run(async (_) => {
    class TodoItem {
      static readonly typeName = 'TodoItem';

      constructor(public readonly text: string, public readonly completed = false) {}

      toggleCompleted() {
        return new TodoItem(this.text, !this.completed);
      }
    }

    class State {
      static readonly typeName = 'State';

      constructor(public readonly todos: readonly TodoItem[]) {}

      addTodo(text: string) {
        return new State([...this.todos, new TodoItem(text)]);
      }
    }

    const original = new State([new TodoItem('Buy milk'), new TodoItem('Walk the dog', true)]);

    const serialized = Serializer.serialize(original);
    const restored: State = Serializer.deserialize(serialized, [State, TodoItem]);

    expect(typeof serialized).toBe('string');
    expect(restored).toBeInstanceOf(State);
    expect(restored).toEqual(original);
    expect(restored.todos.every(todo => todo instanceof TodoItem)).toBe(true);
    expect(restored.todos[0].toggleCompleted().completed).toBe(true);
    expect(restored.addTodo('Read a book').todos).toHaveLength(3);
    expect(original.todos).toHaveLength(2);
    expect(original.todos[0].completed).toBe(false);
    expect(ServerSerializer).toBe(Serializer);
  });
