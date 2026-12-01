import { createContext, useContext } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const context = createContext();
function use() {
  const ctx = useContext(context);
  if (!ctx) throw new Error("useContext must be used within a Session component");
  return ctx;
}

export { context, use };
