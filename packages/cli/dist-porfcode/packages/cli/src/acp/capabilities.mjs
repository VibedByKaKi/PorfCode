import * as ACPCapabilities from "./capabilities.mjs";
const ChildSessionUpdates = "opencode/child-session-updates";
function parse(client) {
  const elicitation = client?.elicitation;
  const compaction = client?.session?.compaction;
  return {
    childSessionUpdates: client?._meta?.[ChildSessionUpdates] === true,
    formElicitation: elicitation?.form !== void 0 && elicitation.form !== null,
    compaction: compaction !== void 0 && compaction !== null
  };
}

export { ChildSessionUpdates, parse };
