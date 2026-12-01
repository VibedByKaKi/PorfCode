import { createComponent, createContext, useContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const PathsContext = createContext();
const AppContext = createContext();
const TerminalEnvironmentContext = createContext();
const StartupContext = createContext();
const LifecycleContext = createContext();
function provider(context, value, children) {
  return createComponent(context.Provider, {
    value: Object.freeze({
      ...value
    }),
    get children() {
      return children();
    }
  });
}
function TuiPathsProvider(props) {
  return provider(PathsContext, props.value, () => props.children);
}
function TuiAppProvider(props) {
  return provider(AppContext, props.value, () => props.children);
}
function TuiTerminalEnvironmentProvider(props) {
  return provider(TerminalEnvironmentContext, props.value, () => props.children);
}
function TuiStartupProvider(props) {
  return provider(StartupContext, props.value, () => props.children);
}
function TuiLifecycleProvider(props) {
  return provider(LifecycleContext, props.value, () => props.children);
}
function required(context, name) {
  const value = useContext(context);
  if (!value) throw new Error(`${name} is missing`);
  return value;
}
function useTuiPaths() {
  return required(PathsContext, "TuiPathsProvider");
}
function useTuiApp() {
  return required(AppContext, "TuiAppProvider");
}
function useTuiTerminalEnvironment() {
  return required(TerminalEnvironmentContext, "TuiTerminalEnvironmentProvider");
}
function useTuiStartup() {
  return required(StartupContext, "TuiStartupProvider");
}
function useTuiLifecycle() {
  return required(LifecycleContext, "TuiLifecycleProvider");
}

export { TuiAppProvider, TuiLifecycleProvider, TuiPathsProvider, TuiStartupProvider, TuiTerminalEnvironmentProvider, useTuiApp, useTuiLifecycle, useTuiPaths, useTuiStartup, useTuiTerminalEnvironment };
