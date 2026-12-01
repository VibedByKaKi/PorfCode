export class DatabaseSync { constructor() { throw new Error("node:sqlite is not available in this build") } }
export class StatementSync {}
export const backup = () => { throw new Error("node:sqlite is not available in this build") }
export const constants = {}
export default { DatabaseSync, StatementSync, backup, constants }
