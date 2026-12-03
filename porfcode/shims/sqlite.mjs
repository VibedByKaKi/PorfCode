// node:sqlite for Porffor, which does not implement it. A small native layer over the SQLite C library (the
// Porffor.link and Porffor.c blocks), and the DatabaseSync and StatementSync classes OpenCode uses on top of it.
// Not implemented: user-defined functions, aggregates, sessions, backup, extension loading, named parameters.
// node:buffer brings in the C helpers (porf_node_bytes, porf_node_str, ...) that the blocks below use.
import 'node:buffer';

Porffor.link`sqlite3`;

Porffor.c`
#include <sqlite3.h>

// JavaScript holds small integer handles (table indexes, 0 meaning none), never raw pointers: large numbers did not
// survive Porffor's comparisons and truthiness checks.
#define PORF_SQ_DBS 256
#define PORF_SQ_STMTS 16384
static sqlite3 *porf_sq_dbs[PORF_SQ_DBS];
static sqlite3_stmt *porf_sq_stmts[PORF_SQ_STMTS];
#define PORF_SQ_D(v) (porf_sq_dbs[(i32)porf_jv_val(v)])
#define PORF_SQ_S(v) (porf_sq_stmts[(i32)porf_jv_val(v)])

static i32 porf_sq_add_db(sqlite3 *p) {
  for (i32 i = 1; i < PORF_SQ_DBS; i++) if (!porf_sq_dbs[i]) { porf_sq_dbs[i] = p; return i; }
  return 0;
}
static i32 porf_sq_add_stmt(sqlite3_stmt *p) {
  for (i32 i = 1; i < PORF_SQ_STMTS; i++) if (!porf_sq_stmts[i]) { porf_sq_stmts[i] = p; return i; }
  return 0;
}

static i32 porf_sq_code = 0;
static char porf_sq_msg[1024] = "";

static void porf_sq_fail(sqlite3 *db, i32 rc) {
  porf_sq_code = db ? sqlite3_extended_errcode(db) : rc;
  const char *m = db ? sqlite3_errmsg(db) : sqlite3_errstr(rc);
  snprintf(porf_sq_msg, sizeof(porf_sq_msg), "%s", m ? m : "unknown error");
}
`;

// A string as UTF-8 bytes with a trailing NUL. Strings reach C as these buffers, not as Porffor string values: the
// string reader in the C helpers saw empty strings for SQL text in the full program.
const utf8 = value => {
  const encoded = Buffer.from(String(value), 'utf8');
  const out = Buffer.alloc(encoded.length + 1);
  out.set(encoded);
  return out;
};

const open = (pathBytes, readOnly) => {
  let handle = 0;
  Porffor.c`{
  const char *p = (const char*)porf_node_u8(pathBytes);
  sqlite3 *db = NULL;
  const i32 flags = (i32)porf_jv_val(readOnly) ? SQLITE_OPEN_READONLY : (SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE);
  const i32 rc = sqlite3_open_v2(p, &db, flags, NULL);
  if (rc != SQLITE_OK) {
    porf_sq_fail(db, rc);
    if (db) sqlite3_close(db);
    handle = 0;
  } else {
    handle = porf_sq_add_db(db);
    if (handle == 0) { sqlite3_close(db); snprintf(porf_sq_msg, sizeof(porf_sq_msg), "too many open databases"); porf_sq_code = 0; }
  }
}`;
  return handle;
};

const close = db => {
  let rc = 0;
  Porffor.c`{ rc = sqlite3_close(PORF_SQ_D(db)); if (rc == SQLITE_OK) PORF_SQ_D(db) = NULL; }`;
  return rc;
};

const execSql = (db, sqlBytes) => {
  let ok = 0;
  Porffor.c`{
  const char *p = (const char*)porf_node_u8(sqlBytes);
  sqlite3 *d = PORF_SQ_D(db);
  const i32 rc = sqlite3_exec(d, p, NULL, NULL, NULL);
  if (rc != SQLITE_OK) porf_sq_fail(d, rc);
  ok = rc == SQLITE_OK;
}`;
  return ok;
};

const prepareSql = (db, sqlBytes) => {
  let handle = 0;
  Porffor.c`{
  const char *p = (const char*)porf_node_u8(sqlBytes);
  sqlite3 *d = PORF_SQ_D(db);
  sqlite3_stmt *st = NULL;
  const i32 rc = sqlite3_prepare_v2(d, p, -1, &st, NULL);
  if (rc != SQLITE_OK) porf_sq_fail(d, rc);
  else if (!st) { porf_sq_code = 0; snprintf(porf_sq_msg, sizeof(porf_sq_msg), "empty SQL statement"); }
  handle = rc == SQLITE_OK && st ? porf_sq_add_stmt(st) : 0;
}`;
  return handle;
};

const finalize = st => {
  Porffor.c`{ sqlite3_finalize(PORF_SQ_S(st)); PORF_SQ_S(st) = NULL; }`;
};

const reset = st => {
  Porffor.c`{ sqlite3_stmt *s = PORF_SQ_S(st); sqlite3_reset(s); sqlite3_clear_bindings(s); }`;
};

// 100 row, 101 done, anything else failed
const step = st => {
  let rc = 0;
  Porffor.c`{
  sqlite3_stmt *s = PORF_SQ_S(st);
  const i32 r = sqlite3_step(s);
  if (r != SQLITE_ROW && r != SQLITE_DONE) porf_sq_fail(sqlite3_db_handle(s), r);
  rc = r;
}`;
  return rc;
};

const paramCount = st => {
  let n = 0;
  Porffor.c`n = sqlite3_bind_parameter_count(PORF_SQ_S(st));`;
  return n;
};

const bindNull = (st, i) => {
  Porffor.c`sqlite3_bind_null(PORF_SQ_S(st), (int)porf_jv_val(i));`;
};
const bindInt = (st, i, v) => {
  Porffor.c`sqlite3_bind_int64(PORF_SQ_S(st), (int)porf_jv_val(i), (sqlite3_int64)porf_jv_val(v));`;
};
const bindDouble = (st, i, v) => {
  Porffor.c`sqlite3_bind_double(PORF_SQ_S(st), (int)porf_jv_val(i), (double)porf_jv_val(v));`;
};
// a bigint, as its decimal text
const bindBigText = (st, i, textBytes) => {
  Porffor.c`{
  const char *p = (const char*)porf_node_u8(textBytes);
  sqlite3_bind_int64(PORF_SQ_S(st), (int)porf_jv_val(i), (sqlite3_int64)strtoll(p, NULL, 10));
}`;
};
const bindText = (st, i, textBytes, length) => {
  Porffor.c`{
  const char *p = (const char*)porf_node_u8(textBytes);
  sqlite3_bind_text(PORF_SQ_S(st), (int)porf_jv_val(i), p, (int)porf_jv_val(length), SQLITE_TRANSIENT);
}`;
};
const bindBlob = (st, i, bytes, length) => {
  Porffor.c`sqlite3_bind_blob(PORF_SQ_S(st), (int)porf_jv_val(i), porf_node_u8(bytes), (int)porf_jv_val(length), SQLITE_TRANSIENT);`;
};

const colCount = st => {
  let n = 0;
  Porffor.c`n = sqlite3_column_count(PORF_SQ_S(st));`;
  return n;
};
const colName = (st, i) => {
  let name;
  Porffor.c`name = porf_node_cstr(sqlite3_column_name(PORF_SQ_S(st), (int)porf_jv_val(i)));`;
  return name;
};
// 1 integer, 2 float, 3 text, 4 blob, 5 null
const colType = (st, i) => {
  let t = 0;
  Porffor.c`t = sqlite3_column_type(PORF_SQ_S(st), (int)porf_jv_val(i));`;
  return t;
};
const colInt = (st, i) => {
  let v = 0;
  Porffor.c`v = (f64)sqlite3_column_int64(PORF_SQ_S(st), (int)porf_jv_val(i));`;
  return v;
};
const colDouble = (st, i) => {
  let v = 0;
  Porffor.c`v = sqlite3_column_double(PORF_SQ_S(st), (int)porf_jv_val(i));`;
  return v;
};
const colText = (st, i) => {
  let text;
  Porffor.c`{
  sqlite3_stmt *s = PORF_SQ_S(st);
  const int c = (int)porf_jv_val(i);
  const unsigned char *t = sqlite3_column_text(s, c);
  text = porf_node_str((const char*)t, (size_t)sqlite3_column_bytes(s, c));
}`;
  return text;
};
const colBlobLength = (st, i) => {
  let n = 0;
  Porffor.c`{
  sqlite3_stmt *s = PORF_SQ_S(st);
  const int c = (int)porf_jv_val(i);
  sqlite3_column_blob(s, c);
  n = sqlite3_column_bytes(s, c);
}`;
  return n;
};
const colBlobCopy = (st, i, into) => {
  Porffor.c`{
  sqlite3_stmt *s = PORF_SQ_S(st);
  const int c = (int)porf_jv_val(i);
  const int n = sqlite3_column_bytes(s, c);
  if (n > 0) memcpy(porf_node_u8(into), sqlite3_column_blob(s, c), (size_t)n);
}`;
};

const changes = db => {
  let n = 0;
  Porffor.c`n = (f64)sqlite3_changes64(PORF_SQ_D(db));`;
  return n;
};
const lastRowId = db => {
  let n = 0;
  Porffor.c`n = (f64)sqlite3_last_insert_rowid(PORF_SQ_D(db));`;
  return n;
};
const autocommit = db => {
  let n = 0;
  Porffor.c`n = sqlite3_get_autocommit(PORF_SQ_D(db));`;
  return n;
};
const lastCode = () => {
  let n = 0;
  Porffor.c`n = porf_sq_code;`;
  return n;
};
const lastMessage = () => {
  let m;
  Porffor.c`m = porf_node_cstr(porf_sq_msg);`;
  return m;
};

const trace = (...args) => { if (process.env.PORFCODE_DEBUG_SQL) console.log('sqlite:', ...args); };

const sqliteError = () => {
  const error = new Error(lastMessage());
  error.code = 'ERR_SQLITE_ERROR';
  error.errcode = lastCode();
  error.errstr = lastMessage();
  return error;
};

const invalidState = message => {
  const error = new Error(message);
  error.code = 'ERR_INVALID_STATE';
  return error;
};

const bindAll = (statement, params) => {
  const st = statement.handle;
  if (params.length > paramCount(st)) {
    const error = new RangeError('column index is out of range');
    error.code = 'ERR_SQLITE_ERROR';
    throw error;
  }
  for (let i = 0; i < params.length; i++) {
    const value = params[i];
    const index = i + 1;
    if (value === null || value === undefined) bindNull(st, index);
    else if (typeof value === 'number') {
      if (Number.isInteger(value) && Math.abs(value) < 9007199254740992) bindInt(st, index, value);
      else bindDouble(st, index, value);
    } else if (typeof value === 'bigint') bindBigText(st, index, utf8(value.toString()));
    else if (typeof value === 'string') {
      const text = utf8(value);
      bindText(st, index, text, text.length - 1);
    }
    else if (typeof value === 'boolean') bindInt(st, index, value ? 1 : 0);
    else if (ArrayBuffer.isView(value)) bindBlob(st, index, value, value.byteLength);
    else {
      const error = new TypeError('Provided value cannot be bound to SQLite parameter ' + index + '.');
      error.code = 'ERR_INVALID_ARG_TYPE';
      throw error;
    }
  }
};

const readColumn = (statement, i) => {
  const st = statement.handle;
  const type = colType(st, i);
  if (type === 5) return null;
  if (type === 1) return statement.readBigInts ? BigInt(colText(st, i)) : colInt(st, i);
  if (type === 2) return colDouble(st, i);
  if (type === 3) return colText(st, i);
  const length = colBlobLength(st, i);
  const bytes = new Uint8Array(length);
  if (length > 0) colBlobCopy(st, i, bytes);
  return bytes;
};

const readRow = (statement, names) => {
  if (statement.returnArrays) {
    const row = [];
    for (let i = 0; i < names.length; i++) row.push(readColumn(statement, i));
    return row;
  }
  const row = {};
  for (let i = 0; i < names.length; i++) row[names[i]] = readColumn(statement, i);
  return row;
};

const columnNames = statement => {
  const names = [];
  const count = colCount(statement.handle);
  for (let i = 0; i < count; i++) names.push(colName(statement.handle, i));
  return names;
};

// Statements and databases are plain objects whose methods close over their state. Class instances with prototype
// methods did not dispatch correctly once the whole OpenCode program was compiled together.
const makeStatement = (database, handle, source) => {
  const state = { handle, readBigInts: false, returnArrays: false };

  // Runs the statement for every row. `limit` stops after that many rows.
  const collect = (params, limit) => {
    trace('collect', source, params.length, limit);
    if (state.handle === 0) throw invalidState('statement has been finalized');
    reset(state.handle);
    bindAll(state, params);
    const names = columnNames(state);
    const rows = [];
    for (;;) {
      const rc = step(state.handle);
      trace('step', rc);
      if (rc === 101) break;
      if (rc !== 100) {
        reset(state.handle);
        throw sqliteError();
      }
      rows.push(readRow(state, names));
      if (rows.length === limit) break;
    }
    reset(state.handle);
    return rows;
  };

  const statement = {
    get sourceSQL() {
      return source;
    },
    setReadBigInts(enabled) {
      state.readBigInts = !!enabled;
    },
    setReturnArrays(enabled) {
      state.returnArrays = !!enabled;
    },
    setAllowBareNamedParameters() {},
    setAllowUnknownNamedParameters() {},
    columns() {
      return columnNames(state).map(name => ({ name, column: null, table: null, database: null, type: null }));
    },
    all(...params) {
      trace('all', params.length);
      return collect(params, -1);
    },
    get(...params) {
      trace('get', params.length);
      return collect(params, 1)[0];
    },
    run(...params) {
      trace('run', params.length);
      collect(params, -1);
      const rowId = lastRowId(database.handle);
      const count = changes(database.handle);
      return {
        changes: state.readBigInts ? BigInt(count) : count,
        lastInsertRowid: state.readBigInts ? BigInt(rowId) : rowId
      };
    },
    *iterate(...params) {
      for (const row of collect(params, -1)) yield row;
    },
    finalize() {
      trace('finalize', source);
      if (state.handle !== 0) finalize(state.handle);
      state.handle = 0;
    }
  };
  return statement;
};

export const StatementSync = makeStatement;

export class DatabaseSync {
  constructor(path, options) {
    if (typeof path !== 'string') {
      const error = new TypeError('The "path" argument must be a string, Buffer, or URL object.');
      error.code = 'ERR_INVALID_ARG_TYPE';
      throw error;
    }
    const opened = open(utf8(path), !!(options && options.readOnly));
    if (opened === 0) throw sqliteError();
    const state = { handle: opened, statements: [] };
    const assertOpen = () => {
      if (state.handle === 0) throw invalidState('database is not open');
    };
    const database = {
      get handle() {
        return state.handle;
      },
      get isOpen() {
        return state.handle !== 0;
      },
      get isTransaction() {
        assertOpen();
        return autocommit(state.handle) === 0;
      },
      exec(sql) {
        trace('exec', sql);
        assertOpen();
        if (!execSql(state.handle, utf8(sql))) throw sqliteError();
      },
      prepare(sql) {
        assertOpen();
        const handle = prepareSql(state.handle, utf8(sql));
        trace('prepared', sql, handle);
        if (handle === 0) throw sqliteError();
        const statement = makeStatement(database, handle, sql);
        state.statements.push(statement);
        return statement;
      },
      close() {
        trace('close');
        assertOpen();
        for (const statement of state.statements) statement.finalize();
        state.statements = [];
        close(state.handle);
        state.handle = 0;
      },
      enableLoadExtension() {},
      loadExtension() {
        throw invalidState('extension loading is not available in PorfCode');
      }
    };
    return database;
  }
}

export const backup = () => {
  throw invalidState('sqlite backup is not available in PorfCode');
};

export const constants = {};

export default { DatabaseSync, StatementSync, backup, constants };
