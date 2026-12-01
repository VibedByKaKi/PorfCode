import { createSimpleContext } from './helper.mjs';

const {
  use: useEpilogue,
  provider: EpilogueProvider
} = createSimpleContext({
  name: "Epilogue",
  init: (props) => props.value
});

export { EpilogueProvider, useEpilogue };
