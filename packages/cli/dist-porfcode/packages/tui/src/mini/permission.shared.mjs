import { permissionPresentation, permissionOptionLabel } from '../util/permission.mjs';
export { permissionAlwaysLines } from '../util/permission.mjs';
import { toolPath } from './tool.mjs';
import { monoPrefix } from './mono.mjs';

function createPermissionBodyState(request) {
  return {
    requestID: request.id,
    sessionID: request.sessionID,
    stage: "permission",
    selected: "once",
    message: "",
    submitting: false
  };
}
function permissionOptions(stage) {
  if (stage === "permission") {
    return ["once", "always", "reject"];
  }
  if (stage === "always") {
    return ["confirm", "cancel"];
  }
  return [];
}
function permissionInfo(request, directory, mono = false) {
  const state = request.tool?.state;
  const info = permissionPresentation(
    {
      action: request.action,
      resources: request.resources,
      metadata: request.metadata,
      input: state?.status === "streaming" ? void 0 : state?.input,
      toolMetadata: state?.status === "streaming" ? void 0 : state?.metadata
    },
    (value) => toolPath(value, { home: true, directory })
  );
  if (!mono) return info;
  return {
    ...info,
    icon: monoPrefix(info.icon, true),
    lines: [
      ...info.diff || info.patch ? [info.diff ?? info.patch] : [],
      ...info.lines.map((line) => monoPrefix(line, true))
    ],
    diff: void 0,
    patch: void 0
  };
}
function permissionLabel(option) {
  return permissionOptionLabel(option);
}
function permissionReply(sessionID, requestID, decision, message) {
  return {
    sessionID,
    requestID,
    decision,
    ...message && message.trim() ? { message: message.trim() } : {}
  };
}
function permissionShift(state, dir, list = permissionOptions(state.stage)) {
  if (list.length === 0) {
    return state;
  }
  const idx = Math.max(0, list.indexOf(state.selected));
  const selected = list[(idx + dir + list.length) % list.length];
  return {
    ...state,
    selected
  };
}
function permissionHover(state, option) {
  return {
    ...state,
    selected: option
  };
}
function permissionRun(state, requestID, option) {
  if (state.submitting) {
    return { state };
  }
  if (state.stage === "permission") {
    if (option === "always") {
      return {
        state: {
          ...state,
          stage: "always",
          selected: "confirm"
        }
      };
    }
    if (option === "reject") {
      return {
        state: {
          ...state,
          stage: "reject",
          selected: "reject"
        }
      };
    }
    return {
      state,
      reply: permissionReply(state.sessionID, requestID, "once")
    };
  }
  if (state.stage !== "always") {
    return { state };
  }
  if (option === "cancel") {
    return {
      state: {
        ...state,
        stage: "permission",
        selected: "always"
      }
    };
  }
  return {
    state,
    reply: permissionReply(state.sessionID, requestID, "always")
  };
}
function permissionReject(state, requestID) {
  if (state.submitting) {
    return void 0;
  }
  return permissionReply(state.sessionID, requestID, "reject", state.message);
}
function permissionCancel(state) {
  return {
    ...state,
    stage: "permission",
    selected: "reject"
  };
}
function permissionEscape(state) {
  if (state.stage === "always") {
    return {
      ...state,
      stage: "permission",
      selected: "always"
    };
  }
  return {
    ...state,
    stage: "reject",
    selected: "reject"
  };
}

export { createPermissionBodyState, permissionCancel, permissionEscape, permissionHover, permissionInfo, permissionLabel, permissionOptions, permissionReject, permissionRun, permissionShift };
