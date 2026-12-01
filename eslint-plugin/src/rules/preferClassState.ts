import { createRule } from '../utils.js';
import { stateStyleVisitor } from '../stateStyle.js';

export default createRule({
  name: 'prefer-class-state',
  meta: {
    type: 'suggestion',
    docs: { description: 'Require classes instead of plain objects for the root state.' },
    schema: [],
    messages: { style: "Use classes instead of plain objects for the root state to keep the project's state style consistent." },
  },
  defaultOptions: [],
  create(context) { return stateStyleVisitor(context, 'class'); },
});
