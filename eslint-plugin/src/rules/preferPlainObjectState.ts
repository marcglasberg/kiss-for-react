import { createRule } from '../utils.js';
import { stateStyleVisitor } from '../stateStyle.js';

export default createRule({
  name: 'prefer-plain-object-state',
  meta: {
    type: 'suggestion',
    docs: { description: 'Require plain objects instead of classes for the root state.' },
    schema: [],
    messages: { style: "Use plain objects instead of classes for the root state to keep the project's state style consistent." },
  },
  defaultOptions: [],
  create(context) { return stateStyleVisitor(context, 'plain'); },
});
