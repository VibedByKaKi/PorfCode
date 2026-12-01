import * as OpencodeArtifacts from "./opencode-artifacts.mjs";
import { createHash } from 'node:crypto';
import { ID } from '../../../../schema/src/session.mjs';
import { request, headers, server, problem } from '../../console-access.mjs';
import { key } from '../../integration/connection.mjs';
import { rootSession } from './opencode-watches.mjs';
import { fnUntraced, flatMap, forEach, scoped, gen, succeed, map, fail } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { Struct, Array as ArraySchema, String, Number, optional } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const header = "x-opencode-artifacts";
const providerID = "console";
const Prepared = Struct({ missing: ArraySchema(String) });
const Published = Struct({ url: String });
const Files = Struct({
  revision: Number,
  files: ArraySchema(
    Struct({ path: String, sha256: String, text: optional(String) })
  )
});
const Problem = Struct({ message: optional(String), owner: optional(String) });
const make = fnUntraced(function* (ctx, http) {
  let current;
  const slugKey = (id) => `artifact-slug:${id}`;
  yield* ctx.experimental.artifact.transform((editor) => {
    if (!current) return;
    const connection = current.connection;
    const wakes = current.wakes;
    const publish = fnUntraced(function* (slug, input, replace) {
      const send = yield* sender(ctx, http, connection, slug);
      const files = Object.entries(input.files).map(([path, bytes]) => ({
        path,
        bytes,
        sha256: createHash("sha256").update(bytes).digest("hex")
      }));
      const prepared = yield* send("POST", "/api/artifacts/prepare", {
        slug,
        files: files.map((file) => ({ path: file.path, sha256: file.sha256, bytes: file.bytes.length })),
        ...replace ? { replace } : {}
      }).pipe(flatMap(schemaBodyJson(Prepared)));
      const sessionID = wakes && input.sessionID ? yield* rootSession(ctx, ID.make(input.sessionID)) : void 0;
      const missing = new Set(prepared.missing);
      yield* forEach(
        new Map(files.filter((file) => missing.has(file.sha256)).map((file) => [file.sha256, file.bytes])),
        ([sha256, bytes]) => send("PUT", `/api/artifacts/blobs/${sha256}`, bytes),
        { concurrency: 4, discard: true }
      );
      return yield* send("PUT", `/api/artifacts/${slug}`, {
        title: input.title.slice(0, 200).trim(),
        files: files.map((file) => ({ path: file.path, sha256: file.sha256 })),
        ...replace ? { replace } : {},
        ...sessionID ? { sessionID } : {}
      }).pipe(flatMap(schemaBodyJson(Published)));
    }, scoped);
    const slugOf = (id) => ctx.storage.get(slugKey(id)).pipe(
      flatMap(
        (slug) => typeof slug === "string" ? succeed(slug) : fail(new Error(`No OpenCode Console artifact for ${id}`))
      )
    );
    editor.add({
      id: providerID,
      name: "OpenCode Console",
      capabilities: ["static"],
      prompt: "Artifacts are private pages the workspace's members open and comment on inside OpenCode Console. Each needs an index.html." + (wakes ? " Comments wake this session." : ""),
      create: (input) => gen(function* () {
        const slug = `${slugify(input.title)?.slice(0, 47).replace(/-+$/, "") ?? "artifact"}-${input.id.slice(-6).toLowerCase()}`;
        const published = yield* publish(slug, input, false);
        yield* ctx.storage.set(slugKey(input.id), slug);
        return { url: published.url };
      }),
      // It's the same artifact, so it shares over the name whoever shared it last.
      update: (id, input) => slugOf(id).pipe(
        flatMap((slug) => publish(slug, input, true)),
        map((published) => ({ url: published.url }))
      ),
      // Console inlines UTF-8 text files up to a limit; the rest download as blobs of the same revision.
      read: (id) => gen(function* () {
        const slug = yield* slugOf(id);
        const send = yield* sender(ctx, http, connection, slug);
        const listing = yield* send("GET", `/api/artifacts/${slug}/files`).pipe(
          flatMap(schemaBodyJson(Files))
        );
        const files = yield* forEach(
          listing.files,
          (file) => file.text !== void 0 ? succeed([file.path, new TextEncoder().encode(file.text)]) : send("GET", `/api/artifacts/${slug}/blobs/${file.sha256}?revision=${listing.revision}`).pipe(
            flatMap((response) => response.arrayBuffer),
            map((bytes) => [file.path, new Uint8Array(bytes)])
          ),
          { concurrency: 4 }
        );
        return Object.fromEntries(files);
      }).pipe(scoped),
      delete: (id) => gen(function* () {
        const slug = yield* slugOf(id);
        const send = yield* sender(ctx, http, connection, slug);
        yield* send("DELETE", `/api/artifacts/${slug}`);
        yield* ctx.storage.remove(slugKey(id));
      }).pipe(scoped)
    });
    editor.default.set(providerID);
  });
  const sync = fnUntraced(function* (connection, wakes) {
    const next = connection && { connection, wakes };
    if (key(next?.connection) === key(current?.connection) && next?.wakes === current?.wakes)
      return;
    current = next;
    yield* ctx.experimental.artifact.reload();
  });
  return { sync };
});
function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 54).replace(/-+$/, "") || void 0;
}
const sender = fnUntraced(function* (ctx, http, connection, slug) {
  const credential = yield* ctx.integration.connection.resolve(connection);
  if (!credential || credential.type === "external")
    return yield* fail(new Error("OpenCode Console is not connected"));
  return (method, path, body) => request(http, {
    url: `${server(credential)}${path}`,
    headers: headers(credential),
    method,
    body
  }).pipe(
    flatMap(
      (response) => response.status < 300 || method === "DELETE" && response.status === 404 ? succeed(response) : problem(response, Problem).pipe(
        flatMap(
          (problem) => fail(
            new Error(
              problem?.owner !== void 0 ? `${problem.owner} already shared an OpenCode Console artifact named ${slug}; give this one another title` : response.status === 404 ? method === "GET" ? `OpenCode Console has no artifact named ${slug}` : "Artifacts are off for this OpenCode Console workspace" : problem?.message ?? `OpenCode Console answered ${response.status}`
            )
          )
        )
      )
    )
  );
});

export { header, make };
