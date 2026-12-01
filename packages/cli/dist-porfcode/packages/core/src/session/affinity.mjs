import * as SessionAffinity from "./affinity.mjs";
const get = (session) => session.parentID ?? session.fork?.sessionID ?? session.id;

export { get };
