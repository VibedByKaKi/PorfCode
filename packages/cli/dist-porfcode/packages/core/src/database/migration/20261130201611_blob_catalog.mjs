import { readdir, stat, open } from 'node:fs/promises';
import path__default from 'node:path';
import { sql } from '../../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { ID } from '../../../../schema/src/blob-store.mjs';
import { Service } from '../../../../util/src/global.mjs';
import { gen, promise, forEach, acquireUseRelease, catchCause, logWarning } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { detectMediaType } from '../../../../ai/src/utils/media-type.mjs';
import { is } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const isID = is(ID);
const migration = {
  id: "20261130201611_blob_catalog",
  up(tx) {
    return gen(function* () {
      yield* tx.run(`
        CREATE TABLE \`blob_v2\` (
          \`id\` text PRIMARY KEY,
          \`session_id\` text,
          \`mime\` text NOT NULL,
          \`bytes\` integer NOT NULL,
          \`name\` text,
          \`width\` integer,
          \`height\` integer,
          \`duration_ms\` integer,
          \`metadata\` text,
          \`time_created\` integer NOT NULL,
          \`time_updated\` integer NOT NULL
        );
      `);
      yield* tx.run(
        `CREATE INDEX \`blob_v2_session_idx\` ON \`blob_v2\` (\`session_id\`,\`time_created\`) WHERE "blob_v2"."session_id" is not null;`
      );
      yield* adoptLegacyBlobs(tx, path__default.join((yield* Service).data, "blobs"));
    });
  }
};
function adoptLegacyBlobs(tx, directory) {
  return gen(function* () {
    const names = yield* promise(() => readdir(directory).catch(() => []));
    yield* forEach(
      names.filter(isID),
      (id) => acquireUseRelease(
        promise(() => open(path__default.join(directory, id))),
        (handle) => gen(function* () {
          const info = yield* promise(() => stat(path__default.join(directory, id)));
          const read = (offset, length) => promise(async () => {
            const buffer = Buffer.alloc(length);
            return buffer.subarray(0, (await handle.read(buffer, 0, length, offset)).bytesRead);
          });
          const size = Number(info.size);
          const mime = detectMediaType(yield* read(0, 64)) ?? "application/octet-stream";
          const time = Math.round(info.mtimeMs);
          yield* tx.run(
            sql`INSERT OR IGNORE INTO blob_v2 (id, mime, bytes, time_created, time_updated)
                VALUES (${id}, ${mime}, ${size}, ${time}, ${time})`
          );
        }),
        (handle) => promise(() => handle.close())
      ).pipe(
        // A file that can't be read is left as it is rather than holding up the upgrade.
        catchCause((cause) => logWarning("skipped an old blob file that could not be read", { id, cause }))
      )
    );
  });
}

export { adoptLegacyBlobs, migration as default };
