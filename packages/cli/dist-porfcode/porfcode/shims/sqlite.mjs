class DatabaseSync { constructor() { throw new Error("node:sqlite is not available in this build") } }
class StatementSync {}
const backup = () => { throw new Error("node:sqlite is not available in this build") };
const constants = {};
const sqlite = { DatabaseSync, StatementSync, backup, constants };

export { DatabaseSync, StatementSync, backup, constants, sqlite as default };
