import * as Database from "./database.mjs";
import { makeWithDefaults } from './drizzle/effect-sqlite/driver.mjs';
import { managesTransactionsNatively } from './drizzle/effect-sqlite/session.mjs';
import { sqliteLayer } from './sqlite.node.mjs';
import { node as node$1, Service as Service$2 } from '../../../util/src/global.mjs';
import { existsSync, closeSync, openSync } from 'node:fs';
import { chmod } from 'node:fs/promises';
import { isAbsolute, join } from 'path';
import { apply } from './migration.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { unwrap, provide, effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, promise, succeed, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeUnsafe, make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { Struct, optional, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const makeDatabase = makeWithDefaults();
Struct({
  path: optional(String)
});
class Service extends Service$1()("@opencode/storage/Database") {
}
const databaseLayer = (lock, legacyCredentials = false) => effect(
  Service,
  gen(function* () {
    const db = yield* makeDatabase;
    const durableObject = managesTransactionsNatively(db.$client);
    if (!durableObject) {
      yield* db.run("PRAGMA journal_mode = WAL");
      yield* db.run("PRAGMA synchronous = NORMAL");
      yield* db.run("PRAGMA busy_timeout = 5000");
      yield* db.run("PRAGMA cache_size = -64000");
    }
    if (!durableObject) yield* db.run("PRAGMA foreign_keys = ON");
    const semaphore = yield* lock;
    yield* semaphore.withPermit(apply(db, { legacyCredentials }));
    return { db };
  }).pipe(orDie)
);
const locks = /* @__PURE__ */ new Map();
function lockFor(filename) {
  const existing = locks.get(filename);
  if (existing) return existing;
  const lock = makeUnsafe(1);
  locks.set(filename, lock);
  return lock;
}
function layer(options = { path: ":memory:" }) {
  return unwrap(
    gen(function* () {
      const provide$1 = (filename2) => (filename2 === ":memory:" ? databaseLayer(make(1)) : databaseLayer(succeed(lockFor(filename2)), true)).pipe(provide(sqliteLayer({ filename: filename2 })));
      const filename = options.path ?? ":memory:";
      if (filename === ":memory:") return provide$1(filename);
      const file = isAbsolute(filename) ? filename : join((yield* Service$2).data, filename);
      yield* promise(() => restrictToOwner(file));
      return provide$1(file);
    })
  );
}
async function restrictToOwner(filename) {
  if (process.platform === "win32") return;
  if (!existsSync(filename)) closeSync(openSync(filename, "a", 384));
  await chmod(filename, 384);
  await Promise.all(
    [`${filename}-wal`, `${filename}-shm`].map(
      (file) => chmod(file, 384).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      })
    )
  );
}
databaseLayer(
  make(1)
);
function configured(options) {
  return makeGlobalNode({ service: Service, layer: layer(options), deps: [node$1] });
}
const node = configured({ path: ":memory:" });

export { Service, configured, layer, node };
