import { Ref } from '../../schema/src/model.mjs';
import path__default from 'node:path';
import { errorMessage } from './util/error.mjs';

const SESSION_PAGE_LIMIT = 50;
class SessionTargetMutationError extends Error {
  name = "SessionTargetMutationError";
  constructor(cause) {
    super(errorMessage(cause), { cause });
  }
}
async function resolveSessionTarget(input) {
  const selection = await selectSession(input);
  const selected = selection.session;
  const location = selection.location ?? await resolveLocation(
    input.client,
    selected ? { directory: selected.location.directory } : input.location,
    input.signal
  );
  const prepared = await input.prepare({
    client: input.client,
    location,
    session: selected,
    model: input.model ?? selected?.model,
    agent: input.agent ?? selected?.agent,
    signal: input.signal
  });
  const session = selected ?? await input.client.session.create(
    {
      id: input.session,
      agent: prepared.agent,
      model: prepared.model,
      location: { directory: location.directory }
    },
    ...requestOptions(input.signal)
  ).catch((error) => {
    throw new SessionTargetMutationError(error);
  });
  if (input.environment !== void 0)
    await input.client.session.environment({ sessionID: session.id, variables: input.environment }, ...requestOptions(input.signal)).catch((error) => {
      throw new SessionTargetMutationError(error);
    });
  return {
    session,
    location,
    model: prepared.model,
    agent: prepared.agent ?? session.agent,
    resume: selected !== void 0
  };
}
function parseSessionTargetModel(value) {
  if (!value) return;
  const model = Ref.parse(value);
  return { providerID: model.providerID, id: model.id, variant: model.variant };
}
async function selectSession(input) {
  const explicit = input.session ? await findSession(input.client, input.session, input.signal) : void 0;
  if (input.session && !explicit) {
    if (input.fork) throw new Error("Session not found");
    return { session: void 0 };
  }
  if (explicit)
    return {
      session: input.fork ? await input.client.session.fork({ sessionID: explicit.id }, ...requestOptions(input.signal)).catch((error) => {
        throw new SessionTargetMutationError(error);
      }) : explicit
    };
  if (!input.continue) return { session: void 0 };
  const location = await resolveLocation(input.client, input.location, input.signal);
  const selected = await latestSession(input.client, location, void 0, input.signal);
  if (!selected) return { session: void 0, location };
  return {
    session: input.fork ? await input.client.session.fork({ sessionID: selected.id }, ...requestOptions(input.signal)).catch((error) => {
      throw new SessionTargetMutationError(error);
    }) : selected
  };
}
async function createWorktreeLocation(input) {
  const base = await resolveLocation(input.client, input.location, input.signal);
  const created = await input.client.worktree.create(
    { projectID: base.project.id, from: base.project.directory, name: input.name },
    ...requestOptions(input.signal)
  ).catch((error) => {
    throw new SessionTargetMutationError(error);
  });
  const subfolder = path__default.relative(base.project.directory, base.directory);
  if (!subfolder || subfolder.startsWith("..") || path__default.isAbsolute(subfolder))
    return { root: created.directory, directory: created.directory };
  const directory = path__default.join(created.directory, subfolder);
  return resolveLocation(input.client, { directory }, input.signal).then(
    () => ({ root: created.directory, directory }),
    () => ({ root: created.directory, directory: created.directory })
  );
}
function findSession(client, sessionID, signal) {
  return client.session.get({ sessionID }, ...requestOptions(signal)).catch((error) => {
    if (error && typeof error === "object" && "_tag" in error && error._tag === "SessionNotFoundError") return void 0;
    throw error;
  });
}
async function latestSession(client, location, cursor, signal) {
  const page = await client.session.list(
    {
      directory: location.directory,
      parentID: null,
      archived: false,
      limit: SESSION_PAGE_LIMIT,
      order: "desc",
      ...cursor ? { cursor } : {}
    },
    ...requestOptions(signal)
  );
  const selected = page.data.find((session) => session.location.directory === location.directory);
  if (selected) return selected;
  if (!page.cursor.next || page.data.length === 0) return;
  return latestSession(client, location, page.cursor.next, signal);
}
function resolveLocation(client, location, signal) {
  if (!location && !signal) return client.location.get();
  if (!location) return client.location.get(void 0, { signal });
  return client.location.get({ location }, ...requestOptions(signal));
}
function requestOptions(signal) {
  return signal ? [{ signal }] : [];
}

export { SessionTargetMutationError, createWorktreeLocation, findSession, parseSessionTargetModel, resolveSessionTarget };
