import * as HomeMemoryPlugin from "./home-memory.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { SessionID } from '../../../schema/src/session-id.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { Service as Service$1 } from '../../../util/src/global.mjs';
import path__default from 'path';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Service } from '../environment/environment.mjs';
import { enabled } from '../flag.mjs';
import { LocalSource } from '../reference.mjs';
import { Struct, Finite, optional, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, serviceOption, gen, forEach, catchCause, logWarning, fnUntraced, option, map, orElseSucceed, andThen, sleep, forever, forkScoped } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome, getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const STATE = "state/global";
const DAY = 24 * 60 * 60 * 1e3;
const MESSAGE_LIMIT = 4e3;
const SESSION_LIMIT = 4e4;
const TOTAL_LIMIT = 2e5;
const State = Struct({ session: optional(SessionID), last: Finite });
const decodeState = decodeUnknownOption(State);
const locks = /* @__PURE__ */ new Map();
const lockFor = (directory) => {
  const current = locks.get(directory);
  if (current) return current;
  const created = makeUnsafe(1);
  locks.set(directory, created);
  return created;
};
const description = (directory, skills) => [
  "Your personal workspace for helping this user across all projects and sessions. It persists between conversations and nothing in it is loaded automatically, so look here before asking the user something they may have told you before, and before redoing work.",
  `- ${path__default.join(directory, "memory")}: what you know about the user and want to remember: preferences, people, accounts, decisions, corrections they gave you. Notes that only apply to one project go in a folder per project, ${path__default.join(directory, "memory", "projects", "<name>")}, named after the project. Rules every contributor should follow belong in the project's own AGENTS.md instead.`,
  `- ${path__default.join(directory, "docs")}: documents you write or manage for the user.`,
  `- ${path__default.join(directory, "scripts")}: reusable scripts you build for recurring tasks.`,
  `- ${skills}: skills you write for the user's recurring workflows, one per ${path__default.join(skills, "<name>", "SKILL.md")} in the standard SKILL.md format. They load automatically as available skills across sessions.`,
  "Read, write, reorganize and delete anything in it whenever it helps. Keep files small and well named so grep finds them. Don't use it for throwaway scratch work."
].join("\n");
const maintenance = (directory, skills, transcripts) => `Daily maintenance of your personal workspace. Nobody is watching; don't ask questions.

Your personal workspace is ${directory}, with memory/ (including memory/projects/<name>/ for notes that only apply to one project), docs/ and scripts/ folders, plus the skills you wrote for the user in ${skills}, one per <name>/SKILL.md, which load automatically. Below are the conversations the user had since the last run (user and assistant text only, long messages cut).

1. Pick up anything worth remembering that isn't saved yet: preferences, facts about the user and the people and things in their life, decisions, corrections, recurring tasks. Put details that only apply to one project in memory/projects/<name>/, a folder named after the project; each conversation's directory tells you which project it came from. Skip one-off details and anything already saved.
2. Update what changed and delete what's stale or wrong.
3. Reorganize: merge duplicates, split files that grew too big, rename unclear files, keep the layout easy to grep.
4. Keep skills accurate and working: fix steps, paths and commands that changed, and turn recurring workflows into skills.

Work only inside ${directory} and ${skills}. Finish with a short summary of what you added, changed and removed.

<conversations>
${transcripts}
</conversations>`;
const Plugin = define({
  id: "opencode.home-memory",
  effect: fn("HomeMemoryPlugin")(function* (ctx) {
    if (!(yield* enabled("home_memory"))) return;
    const environment = yield* serviceOption(Service);
    if (isSome(environment) && !environment.value.local) return;
    const global$1 = yield* Service$1;
    const fs = yield* FSUtil.Service;
    const directory = path__default.join(global$1.data, "files");
    const skills = path__default.join(global$1.config, "skills");
    const lock = lockFor(directory);
    yield* lock.withPermit(
      gen(function* () {
        yield* forEach(
          [
            path__default.join(directory, "memory"),
            path__default.join(directory, "memory", "projects"),
            path__default.join(directory, "docs"),
            path__default.join(directory, "scripts"),
            skills
          ],
          (target) => fs.ensureDir(target),
          { discard: true }
        );
      })
    ).pipe(catchCause((cause) => logWarning("failed to prepare files workspace folders", { cause })));
    yield* ctx.reference.transform((editor) => {
      editor.add(
        "files",
        LocalSource.make({
          type: "local",
          path: AbsolutePath.make(directory),
          description: description(directory, skills)
        })
      );
    });
    const tick = lock.withPermit(
      gen(function* () {
        const now = yield* currentTimeMillis;
        const state = decodeState(yield* ctx.storage.get(STATE)).pipe(getOrUndefined);
        if (!state) return yield* ctx.storage.set(STATE, { last: now });
        if (now - state.last < DAY) return;
        const transcripts = yield* collect(state.last, state.session);
        if (transcripts.length === 0) return yield* ctx.storage.set(STATE, { ...state, last: now });
        const session = yield* existing(state.session);
        yield* ctx.storage.set(STATE, { session, last: now });
        yield* ctx.session.prompt({
          sessionID: session,
          text: maintenance(directory, skills, transcripts),
          delivery: "queue"
        });
      })
    ).pipe(catchCause((cause) => logWarning("memory maintenance failed", { cause })));
    const existing = fnUntraced(function* (sessionID) {
      if (sessionID) {
        const found = yield* ctx.session.get({ sessionID }).pipe(option);
        if (isSome(found)) {
          if (!found.value.time.archived) yield* ctx.session.update({ sessionID, archived: true });
          return found.value.id;
        }
      }
      const created = yield* ctx.session.create({
        title: "Memory maintenance",
        location: { directory: AbsolutePath.make(global$1.home) }
      });
      yield* ctx.session.update({ sessionID: created.id, archived: true });
      return created.id;
    });
    const collect = fnUntraced(function* (since, exclude) {
      const page = yield* ctx.session.list({
        parentID: null,
        order: "desc",
        limit: 100
      });
      const recent = page.data.filter(
        (session) => session.id !== exclude && toEpochMillis(session.time.updated) > since
      );
      const sections = yield* forEach(
        recent,
        (session) => ctx.session.context({ sessionID: session.id }).pipe(
          map((messages) => transcript(session.title ?? session.id, session.location.directory, messages)),
          orElseSucceed(() => "")
        )
      );
      return sections.filter((section) => section.length > 0).reduce((all, section) => all.length + section.length > TOTAL_LIMIT ? all : `${all}${section}

`, "").trim();
    });
    yield* tick.pipe(andThen(sleep("1 hour")), forever, forkScoped);
  })
});
function transcript(title, directory, messages) {
  const lines = messages.flatMap((message) => {
    if (message.type === "user") return [`user: ${cut(message.text)}`];
    if (message.type !== "assistant") return [];
    const text = message.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("");
    return text.length === 0 ? [] : [`assistant: ${cut(text)}`];
  });
  if (!lines.some((line) => line.startsWith("user: "))) return "";
  const body = lines.join("\n");
  return `<conversation title="${title.replaceAll('"', "'")}" directory="${directory.replaceAll('"', "'")}">
${body.length > SESSION_LIMIT ? body.slice(-SESSION_LIMIT) : body}
</conversation>`;
}
function cut(text) {
  return text.length > MESSAGE_LIMIT ? `${text.slice(0, MESSAGE_LIMIT)} [cut]` : text;
}

export { Plugin };
