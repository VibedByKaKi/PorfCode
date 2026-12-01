import { useRenderer, createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createContext, useContext, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createTuiAttention } from '../attention.mjs';
import { useConfig } from '../config/index.mjs';

const AttentionContext = createContext();
function AttentionProvider(props) {
  const config = useConfig();
  const attention = createTuiAttention({
    renderer: useRenderer(),
    config: config.data
  });
  onCleanup(() => attention.dispose());
  return createComponent2(AttentionContext.Provider, {
    value: attention,
    get children() {
      return props.children;
    }
  });
}
function useAttention() {
  const attention = useContext(AttentionContext);
  if (!attention) throw new Error("AttentionProvider is missing");
  return attention;
}

export { AttentionProvider, useAttention };
