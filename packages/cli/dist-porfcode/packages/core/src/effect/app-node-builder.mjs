import * as AppNodeBuilder from "./app-node-builder.mjs";
import { buildLocationServiceMap, selector } from '../location-services.mjs';
import { node as node$1, Service as Service$1 } from '../location-service-map.mjs';
import { compile } from '../../../util/src/effect/layer-node.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node, Service } from '../instance/service.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const instances = makeGlobalNode({
  service: Service,
  layer: effect(Service, map(Service$1, selector)),
  deps: [node$1]
});
function build(root, replacements = []) {
  const bindings = [node.replace(instances), ...replacements];
  return compile(root, {
    replacements: [node$1.replace(buildLocationServiceMap(bindings)), ...bindings]
  });
}

export { build };
