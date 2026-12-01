import * as VideoGeneration from "./video-generation.mjs";
import { randomUUID } from 'node:crypto';
import path__default from 'node:path';
import { sql } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { and, eq } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { VideoID, VideoErrorReason } from '../../schema/src/generate.mjs';
import { Ref as Ref$1 } from '../../schema/src/model.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import '../../util/src/effect/layer-node.mjs';
import { node as node$3, Service as Service$1 } from '../../util/src/global.mjs';
import { node as node$1, Service as Service$3, ID as ID$1 } from './blob-store.mjs';
import { node as node$2, Service as Service$5 } from './database/database.mjs';
import { ProviderRequestError, Service as Service$6, UnavailableError } from './generate.mjs';
import { node as node$4, Service as Service$4, scanAll } from './kv.mjs';
import { make as make$1 } from './kv/lease.mjs';
import { KVTable } from './kv/sql.mjs';
import './location.mjs';
import { node as node$5, Service as Service$2 } from './location-service-map.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { ID } from '../../schema/src/session.mjs';
import { effect, succeed as succeed$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, flatMap, addFinalizer, fnUntraced, orDie, forEach, ignore, tap, sync, void as void_, fail, onError, catch as catch_, logWarning, as, retry, map, succeed, fn, forkIn, option, catchCause, ignoreCause, repeat, forkScoped, provide, catchTag, sleep } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../schema/src/location.mjs';
import { make, remove, clear, run } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberMap.mjs';
import { toMillis, format, minutes, hours, seconds } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { exponential, spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { join } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { toArray, getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Service as Service$7 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { encodeSync, TaggedError, String, decodeUnknownOption, Union, Struct, Finite, optionalKey, Literal, Array as ArraySchema } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class NotFoundError extends TaggedError()("VideoGeneration.NotFoundError", {
  id: String,
  message: String
}) {
}
const INTERVAL = seconds(5);
const DEADLINE = hours(2);
const RETENTION = hours(24);
const PREFIX = "video:";
const LEADER = "video-leader";
const TTL = minutes(1);
function videoPath(file, index) {
  if (index === 0) return file;
  const extension = path__default.extname(file);
  return `${file.slice(0, file.length - extension.length)}-${index}${extension}`;
}
class Service extends Service$7()("@opencode/VideoGeneration") {
}
const fields = { model: Ref$1, location: Ref, created: Finite };
const Job = Union([
  Struct({
    status: Literal("running"),
    remote: String,
    sessionID: optionalKey(ID),
    name: optionalKey(String),
    ...fields
  }),
  Struct({
    status: Literal("completed"),
    blobs: ArraySchema(ID$1),
    finished: Finite,
    ...fields
  }),
  Struct({
    status: Literal("error"),
    reason: VideoErrorReason,
    error: String,
    finished: Finite,
    ...fields
  })
]);
const decode = decodeUnknownOption(Job);
const encode = encodeSync(Job);
const decodeID = decodeUnknownOption(VideoID);
const layer = effect(
  Service,
  gen(function* () {
    const global$1 = yield* Service$1;
    const locations = yield* Service$2;
    const blobs = yield* Service$3;
    const kv = yield* Service$4;
    const db = (yield* Service$5).db;
    const scope$1 = yield* scope;
    const owner = randomUUID();
    const base = Ref.make({ directory: AbsolutePath.make(global$1.config) });
    const checks = yield* make();
    const load = (id) => kv.get(PREFIX + id).pipe(map((stored) => stored === void 0 ? void 0 : getOrUndefined(decode(stored))));
    const lease = yield* make$1({ key: LEADER, owner, ttl: toMillis(TTL) });
    const claim = flatMap(currentTimeMillis, lease.claim);
    yield* addFinalizer(() => lease.release);
    const finish = fnUntraced(function* (id, job, outcome) {
      const now = yield* currentTimeMillis;
      const value = encode({
        model: job.model,
        location: job.location,
        created: job.created,
        ...outcome,
        finished: now
      });
      const updated = yield* db.update(KVTable).set({ value, time_updated: now }).where(and(eq(KVTable.key, PREFIX + id), sql`json_extract(${KVTable.value}, '$.status') = 'running'`)).returning({ key: KVTable.key }).get().pipe(orDie);
      if (updated === void 0 && outcome.status === "completed")
        yield* forEach(outcome.blobs, (blob) => blobs.remove(blob).pipe(ignore), { discard: true });
    });
    const generate = (location, run) => Service$6.pipe(
      flatMap(run),
      provide(locations.get(location)),
      catchTag(
        "FileSystem.DirectoryNotFoundError",
        (error) => fail(new UnavailableError({ message: `Location not found: ${error.directory}` }))
      )
    );
    const download = fnUntraced(function* (job) {
      const videos = yield* generate(job.location, (service) => service.video.result(job.model, job.remote));
      const written = [];
      yield* forEach(
        videos,
        (video, index) => blobs.write(video.stream, {
          sessionID: job.sessionID,
          name: job.name === void 0 ? void 0 : videoPath(job.name, index)
        }).pipe(
          tap((blob) => sync(() => written.push(blob.id))),
          flatMap(
            (blob) => blob.bytes > 0 ? void_ : fail(
              new ProviderRequestError({
                providerID: job.model.providerID,
                reason: "provider",
                message: "The provider returned an empty video"
              })
            )
          )
        )
      ).pipe(
        onError(
          () => forEach(written, (blob) => blobs.remove(blob).pipe(ignore), { discard: true })
        )
      );
      return written;
    });
    const check = fnUntraced(function* (id, job, now) {
      if (now >= job.created + toMillis(DEADLINE))
        return yield* finish(id, job, {
          status: "error",
          reason: "unknown",
          error: `The provider had no result ${format(DEADLINE)} after submission`
        });
      const status = yield* generate(job.location, (service) => service.video.status(job.model, job.remote)).pipe(
        catch_(
          (error) => logWarning("video status read failed", { id, error: error.message }).pipe(
            as({ status: "running" })
          )
        )
      );
      if (status.status === "running") return;
      if (status.status === "error") {
        const reason = status.reason ?? "failed";
        return yield* finish(id, job, { status: "error", reason, error: `The provider reported the job as ${reason}` });
      }
      const outcome = yield* download(job).pipe(
        retry({ times: 2, schedule: exponential("1 second") }),
        map((written) => ({ status: "completed", blobs: written })),
        catch_((error) => succeed({ status: "error", reason: "failed", error: error.message }))
      );
      yield* finish(id, job, outcome);
    });
    const start = fn("VideoGeneration.start")(function* (input, options) {
      const location = options?.location ?? base;
      const submit = gen(function* () {
        const started = yield* generate(location, (service) => service.video.start(input));
        const id = VideoID.create();
        const created = yield* currentTimeMillis;
        yield* kv.set(
          PREFIX + id,
          encode({
            status: "running",
            remote: started.id,
            model: input.model,
            location,
            created,
            ...options?.sessionID === void 0 ? {} : { sessionID: options.sessionID },
            ...options?.name === void 0 ? {} : { name: options.name }
          })
        );
        return { id, status: "running" };
      });
      return yield* join(yield* submit.pipe(forkIn(scope$1, { startImmediately: true })));
    });
    const get = fn("VideoGeneration.get")(function* (id) {
      const missing = new NotFoundError({ id, message: `Video not found: ${id}` });
      const job = yield* load(id);
      if (!job || expired(job, yield* currentTimeMillis)) return yield* missing;
      if (job.status === "running") return { id, status: "running" };
      if (job.status === "error")
        return { id, status: "error", reason: job.reason, error: job.error };
      const found = yield* forEach(job.blobs, (blob) => blobs.get(blob).pipe(option));
      const infos = found.flatMap(toArray);
      if (infos.length === 0) return yield* missing;
      return { id, status: "completed", blobs: infos };
    });
    const wait = (id) => gen(function* () {
      const job = yield* get(id);
      if (job.status !== "running") return job;
      yield* sleep(INTERVAL);
      return yield* wait(id);
    });
    const cancel = fn("VideoGeneration.cancel")(function* (id) {
      const job = yield* load(id);
      if (!job) return yield* new NotFoundError({ id, message: `Video not found: ${id}` });
      if (job.status !== "running") return;
      yield* remove(checks, id);
      yield* finish(id, job, { status: "error", reason: "cancelled", error: "The video generation was cancelled" });
      yield* generate(job.location, (service) => service.video.cancel(job.model, job.remote)).pipe(ignore);
    });
    const tick = gen(function* () {
      const now = yield* currentTimeMillis;
      const running = (yield* forEach(yield* scanAll(kv, PREFIX, 500), (row) => {
        const id = getOrUndefined(decodeID(row.key.slice(PREFIX.length)));
        const job = getOrUndefined(decode(row.value));
        if (!job || expired(job, now)) return kv.remove(row.key).pipe(as([]));
        return succeed(id && job.status === "running" ? [{ id, job }] : []);
      })).flat();
      const leading = running.length > 0 && (yield* claim.pipe(
        catchCause(
          (cause) => logWarning("video leader claim failed", { cause }).pipe(as(false))
        )
      ));
      if (!leading) return yield* clear(checks);
      yield* forEach(
        running,
        (entry) => run(checks, entry.id, check(entry.id, entry.job, now).pipe(ignore), { onlyIfMissing: true }),
        { discard: true }
      );
    });
    yield* tick.pipe(
      ignoreCause({ log: "Error", message: "Video job check failed" }),
      repeat(spaced(INTERVAL)),
      forkScoped
    );
    return Service.of({ start, get, wait, cancel });
  })
);
function expired(job, now) {
  const finished = job.status === "running" ? job.created + toMillis(DEADLINE) : job.finished;
  return finished + toMillis(RETENTION) <= now;
}
succeed$1(
  Service,
  Service.of({
    start: () => fail(new UnavailableError({ message: "Video generation is not supported in this runtime" })),
    get: (id) => fail(new NotFoundError({ id, message: `Video not found: ${id}` })),
    wait: (id) => fail(new NotFoundError({ id, message: `Video not found: ${id}` })),
    cancel: (id) => fail(new NotFoundError({ id, message: `Video not found: ${id}` }))
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { NotFoundError, Service, node, videoPath };
