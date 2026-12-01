import { mergeProps } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createSimpleContext } from './helper.mjs';

const {
  use: useArgs,
  provider: ArgsProvider
} = createSimpleContext({
  name: "Args",
  init: (props) => {
    let pending = props.newSessionID;
    let prompt = props.prompt;
    return mergeProps(props, {
      takePrompt() {
        const text = prompt;
        prompt = void 0;
        return text;
      },
      takeNewSessionID() {
        const id = pending;
        pending = void 0;
        return id;
      },
      restoreNewSessionID(id) {
        pending ??= id;
      }
    });
  }
});

export { ArgsProvider, useArgs };
