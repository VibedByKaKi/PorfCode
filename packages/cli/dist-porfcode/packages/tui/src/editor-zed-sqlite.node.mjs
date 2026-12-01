import { DatabaseSync } from '../../../porfcode/shims/sqlite.mjs';

class Database {
  #database;
  constructor(file, options) {
    this.#database = new DatabaseSync(file, { readOnly: options?.readonly });
  }
  query(sql) {
    const statement = this.#database.prepare(sql);
    return {
      all: (parameters) => parameters ? statement.all(parameters) : statement.all(),
      get: (parameters) => parameters ? statement.get(parameters) : statement.get()
    };
  }
  close() {
    this.#database.close();
  }
}

export { Database };
