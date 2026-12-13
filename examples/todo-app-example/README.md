# What is it?

The `todo-app-example` is a Vite + TypeScript + React web page to demonstrate the use of Async
Redux.

![TodoApp_Web_Scren.jpg](readme-images/TodoApp_Web_Scren.jpg)

## To build and run using IntelliJ

1. Select `Edit Configuration...` in the toolbar.
2. Click the `+` button and select `npm`. A window will open.
3. In `package.json` provide the path to this file:
   `[something]\kiss-for-react\examples\todo-app-example\package.json`
4. In `Command`, select `run`.
5. In `Scripts`, select `dev`.
6. Press the `OK` button to save.
7. In the toolbar, click the green "run" button.

## Note

This project was created following [https://vite.dev/guide](https://vite.dev/guide):

```s
npm create vite@latest todo-app-example -- --template react-ts
```

## Dependency

This example uses `kiss-for-react@3.0.0` from npm.

## Vite configuration

The `resolve.dedupe` setting keeps the app and Kiss on one
copy of React. The state classes declare a stable `typeName` for `ClassPersistor`,
so Vite can shorten class names in production.

## Importing

To import Kiss from `todo-app-example`:

```ts
import {Store, KissAction} from 'kiss-for-react';
```
