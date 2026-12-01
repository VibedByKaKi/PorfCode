import { createSimpleContext } from './helper.mjs';

const {
  use: useExit,
  provider: ExitProvider
} = createSimpleContext({
  name: "Exit",
  init: (input) => input.exit
});

export { ExitProvider, useExit };
