import * as SessionContext from "./context.mjs";
import { node as node$4, Service as Service$4, Ref, Info, VariantID } from '../model.mjs';
import '../permission.mjs';
import { node as node$1, Service as Service$2, ID } from '../agent.mjs';
import { node as node$2, Service as Service$m, instructions } from '../codemode/agents.mjs';
import { node as node$3, Service as Service$l, disabled, unavailable } from '../codemode/api.mjs';
import { make as make$2 } from '../codemode/instructions.mjs';
import { services } from '../codemode/tool.mjs';
import { node as node$5, Service as Service$5 } from '../database/database.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { node as node$6, Service as Service$9, localID } from '../environment/environment.mjs';
import { node as node$7 } from '../file-access.mjs';
import { node as node$8 } from '../file-mutation.mjs';
import { node as node$9 } from '../file-write.mjs';
import { node as node$a, Service as Service$8 } from '../flag.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$c, Service as Service$6 } from '../instruction-discovery.mjs';
import { combine } from '../instructions/index.mjs';
import { make as make$3 } from '../instructions/agent.mjs';
import { node as node$b, Service as Service$3 } from '../instructions/builtins.mjs';
import { node as node$e, Service as Service$a } from '../location.mjs';
import { node as node$f, Service as Service$c } from '../machine/instructions.mjs';
import { node as node$g } from '../environment/environments.mjs';
import { node as node$h, Service as Service$d } from '../mcp/instructions.mjs';
import { node as node$i, Service as Service$e } from '../tool/mcp.mjs';
import { node as node$j, Service as Service$h } from '../reference/instructions.mjs';
import { node as node$o, Service as Service$i } from '../skill/instructions.mjs';
import { node as node$p, Service as Service$k, codeModeAvailable } from '../tool.mjs';
import { modelTools } from '../tool/model-policy.mjs';
import { node as node$q, Service as Service$n } from '../websearch.mjs';
import { make, describe } from './cwd.mjs';
import { node as node$k, Service as Service$b } from './cwd-instructions.mjs';
import { AgentNotFoundError } from './error.mjs';
import { entriesForRunner } from './history.mjs';
import { node as node$d, Service as Service$7 } from './instruction-entry.mjs';
import '../../../schema/src/session-message.mjs';
import { node as node$m, Service as Service$g } from './model-request.mjs';
import { node as node$l, Service as Service$f } from './runner/model.mjs';
import '../../../schema/src/session.mjs';
import { node as node$n, Service as Service$j } from './store.mjs';
import { Service as Service$1, make as make$1, add } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orElseSucceed, die, interrupt, all } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fromRules } from '../permission/policy.mjs';

class Service extends Service$1()("@opencode/SessionContext") {
}
const layer = effect(
  Service,
  gen(function* () {
    const agents = yield* Service$2;
    const builtins = yield* Service$3;
    const model = yield* Service$4;
    const db = (yield* Service$5).db;
    const discovery = yield* Service$6;
    const entries = yield* Service$7;
    const flags = yield* Service$8;
    const environment = yield* Service$9;
    const location$1 = yield* Service$a;
    const sessionCwd = yield* make;
    const cwdInstructions = yield* Service$b;
    const machineInstructions = yield* Service$c;
    const mcpInstructions = yield* Service$d;
    const mcpTools = yield* Service$e;
    const models = yield* Service$f;
    const request = yield* Service$g;
    const referenceInstructions = yield* Service$h;
    const skillInstructions = yield* Service$i;
    const store = yield* Service$j;
    const registry = yield* Service$k;
    const services$1 = yield* services;
    const api = yield* Service$l;
    const agentRunner = yield* Service$m;
    const websearch = yield* Service$n;
    const resolveModel = (session, request2) => models.resolve(session, model.available, request2);
    const selectTitle = fn("SessionContext.selectTitle")(function* (session) {
      const agent = yield* agents.get(ID.make("title"));
      if (!agent) return;
      const primary = yield* resolveModel(session, { kind: "title", agent: agent.id }).pipe(
        orElseSucceed(() => void 0)
      );
      const candidate = yield* gen(function* () {
        if (agent.model) {
          const info2 = yield* model.get(agent.model.providerID, agent.model.id);
          return info2 && { info: info2, variant: agent.model.variant ?? minimalVariant(info2) };
        }
        if (!primary) return;
        const small = yield* model.small(primary.ref.providerID);
        if (small) return { info: small, variant: minimalVariant(small) };
        const info = yield* model.get(primary.ref.providerID, primary.ref.id);
        const variant = info && lowerVariant(info, primary.ref.variant);
        return variant && { info, variant };
      });
      const preferred = candidate && (yield* resolveModel(
        {
          ...session,
          model: Ref.make({
            providerID: candidate.info.providerID,
            id: candidate.info.id,
            ...candidate.variant ? { variant: candidate.variant } : {}
          })
        },
        { kind: "title", agent: agent.id }
      ).pipe(orElseSucceed(() => void 0)));
      const selected = preferred ?? primary;
      if (!selected) return;
      return { agent, primary, selected };
    });
    const select = fn("SessionContext.select")(function* (sessionID) {
      const session = yield* store.get(sessionID);
      if (!session) return yield* die(new Error(`Session not found: ${sessionID}`));
      if (session.location.directory !== location$1.directory || session.location.workspaceID !== location$1.workspaceID)
        return yield* interrupt;
      yield* mcpTools.flush;
      const agent = yield* agents.select(session.agent);
      if (!agent.info) return yield* new AgentNotFoundError({ sessionID: session.id, agent: session.agent ?? agent.id });
      const policy = fromRules(agent.info.permissions, session.permissions ?? []);
      const [selected, hasWebSearch, fullCodeMode, opencodeApi, codeModeAgents] = yield* all(
        [
          models.select(session, model.available).pipe(orElseSucceed(() => void 0)),
          websearch.available(),
          flags.enabled("full_codemode"),
          flags.enabled("opencode_api"),
          flags.enabled("codemode_agents")
        ],
        { concurrency: "unbounded" }
      );
      const fallbackRef = session.model ?? agent.info.model;
      const policyModel = selected?.info ?? (fallbackRef && Info.default(fallbackRef.providerID, fallbackRef.id));
      const tools = yield* registry.snapshot(policy, {
        services: services$1,
        // `opencode://` reaches this server's own API, which a confined workspace environment must not.
        api: make$1(
          Service$l,
          environment.id === localID ? opencodeApi ? api : disabled : unavailable
        ).pipe(add(Service$a, location$1)),
        ...codeModeAgents ? { agents: make$1(Service$m, agentRunner) } : {},
        // An agent that can't run `execute` (such as explore) keeps every tool direct, so give it the flag-off policy.
        tools: modelTools({
          model: policyModel,
          websearch: hasWebSearch,
          fullCodeMode: fullCodeMode && codeModeAvailable(policy)
        })
      });
      const cwd = yield* sessionCwd.current(session.id);
      const loaded = yield* all(
        {
          builtins: builtins.load({ cwd: cwd && describe(cwd, environment.id) }),
          cwd: cwdInstructions.load(cwd, session.id),
          discovery: discovery.load(),
          skills: skillInstructions.load(policy),
          references: referenceInstructions.load(),
          mcp: mcpInstructions.load(tools),
          machines: machineInstructions.load(),
          entries: entries.load(sessionID)
        },
        { concurrency: "unbounded" }
      );
      return {
        session,
        agent: { ...agent, info: agent.info },
        // Ordered from most to least shared across sessions so the baseline stays a reusable
        // prompt-cache prefix: user-level catalog and guidance, then project instructions, then
        // the date and environment, which vary by day and directory.
        instructions: combine([
          make$2(tools.codeModeCatalog),
          instructions(codeModeAgents && tools.codeModeCatalog !== void 0),
          loaded.mcp,
          loaded.references,
          loaded.skills,
          loaded.machines,
          loaded.discovery,
          loaded.builtins,
          loaded.cwd,
          loaded.entries,
          // Last: it changes whenever the user switches agents, so the sources above stay cached.
          make$3(agent.info)
        ]),
        tools
      };
    });
    const load = fn("SessionContext.load")(function* (selection) {
      const model2 = yield* resolveModel(selection.session, { kind: "primary", agent: selection.agent.id });
      const history = yield* entriesForRunner(
        db,
        selection.session.id,
        selection.instructions,
        model2.ref
      );
      return {
        session: selection.session,
        agent: selection.agent,
        model: model2,
        initial: history.initial,
        messages: history.entries.map((entry) => entry.message),
        tools: selection.tools
      };
    });
    return Service.of({ select, load, resolveModel, selectTitle, request });
  })
);
const MINIMAL_REASONING_VARIANTS = ["none", "minimal", "low"].map((id) => VariantID.make(id));
const minimalVariant = (info) => MINIMAL_REASONING_VARIANTS.find((id) => info.variants.some((item) => item.id === id));
const lowerVariant = (info, selected) => {
  const rank = (id) => info.variants.findIndex((item) => item.id === id);
  return MINIMAL_REASONING_VARIANTS.find((id) => rank(id) !== -1 && (id !== "low" || rank(id) < rank(selected)));
};
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [
    node$1,
    node$2,
    node$3,
    node$4,
    node$5,
    node$6,
    node$7,
    node$8,
    node$9,
    node$a,
    node$b,
    node$c,
    node$d,
    node$e,
    node$f,
    node$g,
    node$h,
    node$i,
    node$j,
    node$k,
    node$l,
    node$m,
    node$n,
    node$o,
    node$p,
    node$q
  ]
});

export { Service, node };
