import { Info, ID } from '../../../schema/src/agent.mjs';
import { response } from '../../../schema/src/location.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { AgentNotFoundError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const AgentGroup = make("server.agent").add(
  get("agent.list", "/api/agent", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "agent.list",
      summary: "List agents",
      description: "Retrieve currently registered agents."
    })
  )
).add(
  get("agent.get", "/api/agent/:agentID", {
    params: { agentID: ID },
    query: LocationQuery,
    success: response(Info),
    error: AgentNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "agent.get",
      summary: "Get agent",
      description: "Retrieve a single currently registered agent."
    })
  )
).annotateMerge(annotations({ title: "agent" }));

export { AgentGroup };
