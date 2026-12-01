import { Service } from '../../../core/src/agent.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { AgentNotFoundError } from '../../../protocol/src/errors.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { fn, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const AgentHandler = group(
  Api,
  "server.agent",
  (handlers) => handlers.handle("agent.list", () => response(Service.use((agent) => agent.list()))).handle(
    "agent.get",
    fn(function* (ctx) {
      const agent = yield* Service.use((service) => service.get(ctx.params.agentID));
      if (!agent)
        return yield* new AgentNotFoundError({
          agentID: ctx.params.agentID,
          message: `Agent not found: ${ctx.params.agentID}`
        });
      return yield* response(succeed(agent));
    })
  )
);

export { AgentHandler };
