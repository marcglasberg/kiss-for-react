import { expect } from '@jest/globals';
import { Bdd, Feature, FeatureFileReporter, reporter, val } from 'easy-bdd-tool-jest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { JsxEmit, ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { ClassPersistor } from '../src';

reporter(new FeatureFileReporter());
const feature = new Feature('Todo storage');

// The examples install their own UI dependencies separately from the library.
// Run their storage callbacks with an isolated storage and no UI or device.
function loadPersistor(app: string, data: Map<string, string>) {
  const fileName = join(__dirname, '../examples', app, 'src/infra/StoreParameters.tsx');
  const { outputText } = transpileModule(readFileSync(fileName, 'utf8'), {
    fileName,
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022, jsx: JsxEmit.ReactJSX },
  });
  const storage = {
    clear: () => data.clear(),
    removeItem: (key: string) => data.delete(key),
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  };
  const exports = {} as { persistor: ClassPersistor<unknown> };
  runInNewContext(outputText, {
    exports,
    window: { localStorage: storage },
    require(name: string) {
      if (name === '@react-native-async-storage/async-storage') return { __esModule: true, default: storage };
      if (name === 'kiss-for-react') return { ClassPersistor };
      if (name.startsWith('../business/')) {
        return {
          State: class State { static typeName = 'State'; },
          TodoItem: class TodoItem { static typeName = 'TodoItem'; },
          TodoList: class TodoList { static typeName = 'TodoList'; },
          Filter: class Filter { static typeName = 'Filter'; },
        };
      }
      return {};
    },
  });
  return exports.persistor;
}

Bdd(feature)
  .scenario('Deleting saved todos preserves other data in the same storage.')
  .given('The app has saved its state and an unrelated preference.')
  .when('The app deletes the saved state.')
  .then('The state is gone and the preference remains.')
  .example(val('App', 'todo-app-example'))
  .example(val('App', 'todo-app-nextjs'))
  .example(val('App', 'TodoAppReactNative'))
  .run(async (ctx) => {
    const data = new Map([['theme', 'dark']]);
    const persistor = loadPersistor(ctx.example.val('App'), data);
    await persistor.saveSerialized('saved');
    expect(data.get('state')).toBe('saved');

    await persistor.deleteState();

    expect(data.has('state')).toBe(false);
    expect(data.get('theme')).toBe('dark');
  });
