import { setHiddenProperty } from './Esserializer/general';
import { StoreException } from './StoreException';

type StateClass = abstract new (...args: any[]) => any;
type StateClassDecorator = (target: StateClass, context?: {
  addInitializer(initializer: (this: StateClass) => void): void;
}) => void;

/**
 * Optional class decorator that declares that a class belongs to application state.
 *
 * Marking each state class makes its purpose visible to readers, AI agents, and tools
 * without having to find the store that uses it. The Kiss ESLint plugin recognizes
 * annotated classes and checks them even when no store uses them yet. Automatic state
 * class detection remains available without this decorator.
 *
 * The optional `kiss-for-react/missing-state-class` ESLint rule (off by default) requires
 * this decorator on detected state classes, including nested classes. It also warns
 * about decorators on classes outside the detected state. Enable TypeScript type
 * information in ESLint to detect state classes across files.
 *
 * Use `@stateClass` to mark a class without changing it. Use `@stateClass('User')`
 * to also give it a stable name for ClassPersistor and Serializer. This replaces
 * `static readonly typeName = 'User';`. If you use both, the names must match.
 * You still need to supply the class when reading saved data.
 *
 * It supports modern TypeScript class decorators and legacy `experimentalDecorators`.
 * Your application's compiler must support decorator syntax. Applications that do not
 * use this decorator need no decorator configuration.
 * With TypeScript 5 or later, omit `experimentalDecorators` (or use `false`) for modern
 * decorators. For the legacy format, set `compilerOptions.experimentalDecorators: true`
 * in `tsconfig.json`. Babel or SWC must also be configured to accept the chosen decorator
 * format if they compile the application. ESLint's `projectService` is a separate setting.
 * The linter README's "Configuring decorators" section gives a configuration example.
 *
 * @example
 * ```ts
 * @stateClass('User')
 * class User {
 *   constructor(public readonly name: string) {}
 * }
 * ```
 */
export function stateClass(target: StateClass, context?: unknown): void;
export function stateClass(name: string): StateClassDecorator;
export function stateClass(targetOrName: StateClass | string, _context?: unknown): void | StateClassDecorator {
  if (typeof targetOrName === 'function') return;
  const name = targetOrName;
  return (target, context) => {
    // Modern decorators run before static fields. Legacy decorators run after them.
    if (context) context.addInitializer(function () { setTypeName(this, name); });
    else setTypeName(target, name);
  };
}

function setTypeName(target: StateClass, name: string) {
  validateTypeName(target, name);
  if (Object.prototype.hasOwnProperty.call(target, 'typeName')) {
    const current = Reflect.get(target, 'typeName');
    if (current !== name)
      throw new StoreException(
        `Class "${target.name}" has conflicting names. @stateClass('${name}') and static typeName "${current}" must match.`);
    return;
  }
  setHiddenProperty(target, 'typeName', name);
}

/** @internal */
export function validateTypeName(target: {name: string}, name: string): void {
  if (typeof name !== 'string' || name.length === 0 || name.startsWith('@'))
    throw new StoreException(
      `The saved name of class "${target.name}" must be a non-empty string that does not start with "@".`);
}
