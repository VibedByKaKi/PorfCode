import * as McpResilience from "./resilience.mjs";
import { sql } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, or, lt, lte, gte } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import '../database/database.mjs';
import { prefixEnd } from '../kv.mjs';
import { KVTable } from '../kv/sql.mjs';
import { decodeUnknownOption, encodeSync, toCodecJson, Struct, Number, Array as ArraySchema, String, optional, Record, Unknown, StructWithRest, mutable, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fnUntraced, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';

const BACKOFF_MS = 1e3;
const MAX_BACKOFF_MS = 1e4;
const nextRetry = (previous, now) => {
  const failures = (previous?.failures ?? 0) + 1;
  return {
    failures,
    retryAt: now + Math.min(BACKOFF_MS * 2 ** Math.min(failures - 1, 5), MAX_BACKOFF_MS)
  };
};
const SAVED_PREFIX = "mcp/tools/";
const SAVED_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
const Saved = Struct({
  updated: Number,
  instructions: optional(String),
  tools: ArraySchema(
    Struct({
      name: String,
      title: optional(String),
      description: optional(String),
      inputSchema: StructWithRest(
        Struct({
          type: Literal("object"),
          properties: optional(Record(String, Unknown)),
          required: optional(mutable(ArraySchema(String)))
        }),
        [Record(String, Unknown)]
      ),
      outputSchema: optional(Record(String, Unknown)),
      annotations: optional(Record(String, Unknown)),
      execution: optional(Record(String, Unknown)),
      _meta: optional(Record(String, Unknown))
    })
  )
});
const SavedJson = toCodecJson(Saved);
const decodeSaved = decodeUnknownOption(SavedJson);
const encodeSaved = encodeSync(SavedJson);
const prune = fnUntraced(function* (database) {
  const scannedAt = yield* currentTimeMillis;
  const before = scannedAt - SAVED_TTL_MS;
  const end = prefixEnd(SAVED_PREFIX);
  yield* database.db.delete(KVTable).where(
    and(
      gte(KVTable.key, SAVED_PREFIX),
      end === void 0 ? void 0 : lt(KVTable.key, end),
      // A save that lands after this scan updates time_updated and cannot be removed by it.
      lte(KVTable.time_updated, scannedAt),
      or(lt(KVTable.time_updated, before), sql`json_extract(${KVTable.value}, '$.updated') is null`)
    )
  ).run().pipe(orDie);
});

export { SAVED_PREFIX, SAVED_TTL_MS, decodeSaved, encodeSaved, nextRetry, prune };
