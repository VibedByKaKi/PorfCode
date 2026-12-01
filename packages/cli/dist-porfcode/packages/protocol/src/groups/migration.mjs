import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { Union, Struct, Literals, Literal, String, optional, Int, isGreaterThanOrEqualTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const V1MigrationProgress = Struct({
  label: String,
  numerator: optional(Int.check(isGreaterThanOrEqualTo(0))),
  denominator: optional(Int.check(isGreaterThanOrEqualTo(0)))
});
const V1MigrationStatus = Union([
  Struct({ status: Literals(["required", "completed"]) }),
  Struct({ status: Literal("running"), progress: V1MigrationProgress }),
  Struct({ status: Literal("error"), error: String })
]);
const MigrationGroup = make("server.migration").add(
  get("migration.v1.status", "/api/experimental/migration/v1", {
    success: V1MigrationStatus
  }).annotateMerge(
    annotations({
      identifier: "experimental.migration.v1.status",
      summary: "Get V1 migration status",
      description: "Return the progress of the V1 to V2 session history migration."
    })
  )
).annotateMerge(annotations({ title: "migration" }));

export { MigrationGroup, V1MigrationStatus };
