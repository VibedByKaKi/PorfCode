import * as ACPChild from "./child.mjs";
const UpdateMethod = "opencode/session/child_update";
const MetaKey = "opencode/child-session";
function update(rootSessionID, child, event) {
  return {
    rootSessionId: rootSessionID,
    childSessionId: child.id,
    parentSessionId: child.parentID,
    depth: child.depth,
    ...child.title ? { title: child.title } : {},
    ...event
  };
}
function project(sessionUpdate, child) {
  const projected = { ...sessionUpdate };
  projected._meta = { ...projected._meta, ...meta(child) };
  if (projected.sessionUpdate === "tool_call" || projected.sessionUpdate === "tool_call_update") {
    projected.toolCallId = toolCallID(child, projected.toolCallId);
    if (projected.title) projected.title = prefixTitle(child, projected.title);
  }
  return projected;
}
function meta(child) {
  return {
    [MetaKey]: {
      id: child.id,
      parentID: child.parentID,
      depth: child.depth,
      ...child.title ? { title: child.title } : {}
    }
  };
}
function toolCallID(child, id) {
  return child ? `${child.id}:${id}` : id;
}
function prefixTitle(child, value) {
  return child?.title ? `${child.title}: ${value}` : value;
}

export { MetaKey, UpdateMethod, meta, prefixTitle, project, toolCallID, update };
