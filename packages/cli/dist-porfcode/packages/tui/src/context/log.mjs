import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createContext, useContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const LogContext = createContext();
function LogProvider(props) {
  return createComponent2(LogContext.Provider, {
    get value() {
      return props.log;
    },
    get children() {
      return props.children;
    }
  });
}
function useLog(tags = {}) {
  const sink = useContext(LogContext);
  if (!sink) throw new Error("Log context must be used within a LogProvider");
  const write = (level, message, extra = {}) => sink(level, message, {
    ...tags,
    ...extra
  });
  return {
    debug: (message, extra) => write("debug", message, extra),
    info: (message, extra) => write("info", message, extra),
    warn: (message, extra) => write("warn", message, extra),
    error: (message, extra) => write("error", message, extra)
  };
}

export { LogProvider, useLog };
