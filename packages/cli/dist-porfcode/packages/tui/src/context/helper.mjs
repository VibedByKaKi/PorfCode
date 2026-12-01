import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useContext, Show, createContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function createSimpleContext(input) {
  const ctx = createContext();
  return {
    context: ctx,
    provider: (props) => {
      const init = input.init(props);
      return (
        // @ts-expect-error
        createComponent2(Show, {
          get when() {
            return init.ready === void 0 || init.ready === true;
          },
          get children() {
            return createComponent2(ctx.Provider, {
              value: init,
              get children() {
                return props.children;
              }
            });
          }
        })
      );
    },
    use() {
      const value = useContext(ctx);
      if (!value) throw new Error(`${input.name} context must be used within a context provider`);
      return value;
    }
  };
}

export { createSimpleContext };
