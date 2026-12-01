import * as UsageLimits from "./usage-limits.mjs";
import { ID as ID$1 } from '../../schema/src/model.mjs';
import { USDPerMillionTokens, USD } from '../../schema/src/money.mjs';
import { ID as ID$2 } from '../../schema/src/provider.mjs';
import { Budget } from '../../schema/src/usage-limits.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { httpClient } from '../../util/src/effect/app-node-platform.mjs';
import { server, request, headers } from './console-access.mjs';
import { node as node$1, Service as Service$1, ID } from './integration.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, mapError, all, timeoutOrElse, fail, flatMap, succeed, map, scoped } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, withScope } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { seconds } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String, Array as ArraySchema, Struct, DateFromString, Boolean, Finite, optional, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { filterStatusOk } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { schemaBodyJson } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { get, acceptJson, bearerToken, setHeader } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';

class UnavailableError extends TaggedError()("UsageLimits.UnavailableError", {
  message: String
}) {
}
class Service extends Service$2()("@opencode/UsageLimits") {
}
const layer = effect(
  Service,
  gen(function* () {
    const integrations = yield* Service$1;
    const http = yield* HttpClient;
    const get = fn("UsageLimits.get")(function* () {
      const connection = yield* integrations.connection.active(ID.make("opencode"));
      if (!connection) return void 0;
      const credential = yield* integrations.connection.resolve(connection).pipe(mapError((error) => new UnavailableError({ message: error.message })));
      if (!credential || credential.type === "external") return void 0;
      const workspaceID = credential.metadata?.orgID;
      if (typeof workspaceID !== "string") return void 0;
      const server$1 = server(credential);
      const [budgets, go] = yield* all(
        [readBudgets(http, server$1, credential), readGo(http, server$1, credential, workspaceID)],
        { concurrency: 2 }
      ).pipe(
        timeoutOrElse({
          duration: seconds(15),
          orElse: () => fail(new UnavailableError({ message: "OpenCode Console usage limits timed out" }))
        })
      );
      return {
        workspace: {
          id: workspaceID,
          ...typeof credential.metadata?.orgName === "string" ? { name: credential.metadata.orgName } : {},
          usageURL: `${server$1}/${workspaceID}/activity/overview`
        },
        ...go === void 0 ? {} : { go },
        budgets
      };
    });
    return Service.of({ get });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, httpClient]
});
const ConsoleBudget = Struct({
  ruleID: String,
  limitDollars: Finite,
  spentDollars: Finite,
  scope: Budget.fields.scope,
  per: Budget.fields.per,
  coverage: Budget.fields.coverage,
  models: ArraySchema(
    Struct({
      providerID: String,
      modelID: String,
      name: String,
      spentDollars: optional(Finite)
    })
  ),
  vendors: ArraySchema(Struct({ id: String, name: String })),
  inputPriceAtLeast: optional(Finite),
  picked: Boolean,
  shared: Boolean,
  resetsAt: DateFromString
});
const GoMeter = Struct({
  status: Literals(["ok", "rate-limited"]),
  percent: Finite,
  resetsAt: DateFromString
});
const GoUsage = Struct({ usage: Struct({ rolling: GoMeter, weekly: GoMeter, monthly: GoMeter }) });
function readBudgets(http, server, credential) {
  return request(http, {
    url: `${server}/api/policies/current-budgets`,
    headers: headers(credential)
  }).pipe(
    flatMap(
      (response) => response.status === 403 ? succeed([]) : filterStatusOk(response).pipe(
        flatMap(schemaBodyJson(ArraySchema(ConsoleBudget))),
        map(
          (budgets) => budgets.map((budget) => ({
            id: budget.ruleID,
            limit: USD.make(budget.limitDollars),
            spent: USD.make(budget.spentDollars),
            scope: budget.scope,
            per: budget.per,
            coverage: budget.coverage,
            models: budget.models.map((model) => ({
              providerID: ID$2.make(model.providerID),
              modelID: ID$1.make(model.modelID),
              name: model.name,
              ...model.spentDollars === void 0 ? {} : { spent: USD.make(model.spentDollars) }
            })),
            vendors: budget.vendors.map((vendor) => vendor.name),
            ...budget.inputPriceAtLeast === void 0 ? {} : { inputPriceAtLeast: USDPerMillionTokens.make(budget.inputPriceAtLeast) },
            picked: budget.picked,
            shared: budget.shared,
            resetsAt: budget.resetsAt.getTime()
          }))
        )
      )
    ),
    scoped,
    mapError(
      (error) => new UnavailableError({ message: `OpenCode Console budgets are unavailable: ${error.message}` })
    )
  );
}
function readGo(http, server, credential, workspaceID) {
  return withScope(http).execute(
    get(`${new URL(server).origin}/zen/go/v1/usage`).pipe(
      acceptJson,
      bearerToken(credential.type === "oauth" ? credential.access : credential.key),
      setHeader("x-opencode-org-id", workspaceID)
    )
  ).pipe(
    flatMap(
      (response) => response.status === 403 ? succeed(void 0) : filterStatusOk(response).pipe(
        flatMap(schemaBodyJson(GoUsage)),
        map((body) => ({
          rolling: meter(body.usage.rolling),
          weekly: meter(body.usage.weekly),
          monthly: meter(body.usage.monthly)
        }))
      )
    ),
    scoped,
    mapError(
      (error) => new UnavailableError({ message: `OpenCode Go usage is unavailable: ${error.message}` })
    )
  );
}
function meter(value) {
  return { percent: value.percent, limited: value.status === "rate-limited", resetsAt: value.resetsAt.getTime() };
}

export { Service, UnavailableError, layer, node };
