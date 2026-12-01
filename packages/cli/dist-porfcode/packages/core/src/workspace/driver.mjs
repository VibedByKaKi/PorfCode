import * as WorkspaceDriver from "./driver.mjs";
import '../../../schema/src/workspace.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { succeed as succeed$1, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Record, Json, String, TaggedError, optional, Defect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Binding = Record(String, Json);
class Error extends TaggedError()("WorkspaceDriver.Error", {
  message: optional(String),
  cause: optional(Defect())
}) {
}
class ProviderNotFound extends TaggedError()("WorkspaceDriver.ProviderNotFound", {
  provider: String
}) {
}
class RegistryService extends Service$1()(
  "@opencode/WorkspaceDriverRegistry"
) {
}
const registry = (drivers) => ({
  get: (provider) => {
    const driver = Object.hasOwn(drivers, provider) ? drivers[provider] : void 0;
    return driver ? succeed$1(driver) : fail(new ProviderNotFound({ provider }));
  }
});
const registryNode = (drivers) => makeGlobalNode({
  service: RegistryService,
  layer: succeed(RegistryService, RegistryService.of(registry(drivers))),
  deps: []
});
const node = registryNode({});

export { Binding, Error, ProviderNotFound, RegistryService, node, registry, registryNode };
