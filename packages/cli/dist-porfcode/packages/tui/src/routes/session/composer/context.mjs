import { createContext, useContext } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const ComposerContext = createContext();
function useComposerTab() {
  const ctx = useContext(ComposerContext);
  if (!ctx) throw new Error("useComposerTab must be used within a Composer");
  return ctx;
}

export { ComposerContext, useComposerTab };
