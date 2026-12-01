import { resolve } from '../config/index.mjs';
import { loadRunProviders } from './catalog.shared.mjs';
import { resolveCurrentSession, sessionHistory } from './session.shared.mjs';
import { pickVariant } from './variant.shared.mjs';

function emptyModelInfo() {
  return {
    providers: []
  };
}
function emptySessionInfo() {
  return {
    first: true,
    history: [],
    variant: void 0
  };
}
function defaultRunTuiConfig(platform) {
  return resolve({}, { terminalSuspend: platform !== "win32" });
}
async function loadModelInfo(sdk, location, signal) {
  return { providers: await loadRunProviders(sdk, location, signal) };
}
async function resolveModelInfo(sdk, location, signal) {
  return loadModelInfo(sdk, location, signal).catch(() => emptyModelInfo());
}
function resolveModelInfoStrict(sdk, location, signal) {
  return loadModelInfo(sdk, location, signal);
}
async function resolveSessionInfo(sdk, sessionID, model, signal) {
  return resolveCurrentSession(sdk, sessionID, signal).then((session) => ({
    first: session.first,
    history: sessionHistory(session),
    model: session.model,
    variant: pickVariant(model ?? session.model, session)
  })).catch(() => emptySessionInfo());
}
async function resolveRunTuiConfig(config, platform = "linux") {
  return Promise.resolve(config).then((value) => value ?? defaultRunTuiConfig(platform)).catch(() => defaultRunTuiConfig(platform));
}
function resolveMiniSettings(config) {
  return {
    thinking: config?.mini?.thinking ?? "show",
    tools: config?.mini?.tools ?? "hide",
    shell_output: config?.mini?.shell_output ?? "hide",
    turn_summary: config?.mini?.turn_summary ?? "show",
    footer: config?.mini?.footer ?? "show",
    splash: config?.mini?.splash ?? "show",
    work_spinner: config?.mini?.work_spinner ?? "block-soft-slide",
    mono: config?.mini?.mono ?? false
  };
}

export { resolveMiniSettings, resolveModelInfo, resolveModelInfoStrict, resolveRunTuiConfig, resolveSessionInfo };
