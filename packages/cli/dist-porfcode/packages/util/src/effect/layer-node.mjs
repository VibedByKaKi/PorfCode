import * as LayerNode from "./layer-node.mjs";
import { track } from '../teardown.mjs';
import { nominal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Brand.mjs';
import { Service as Service$1, get, getOrUndefined, make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isLayer, mock, fromBuild, succeed, CurrentMemoMap, provideMerge, empty, suspend, provide, buildWithMemoMap, flatMap, makeMemoMapUnsafe, succeedContext } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map, gen, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { addFinalizer } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';

const GraphTypeId = Symbol("LayerNode.Graph");
const ReplacementTypeId = Symbol("LayerNode.Replacement");
const makeTag = nominal();
class GraphValue {
  [GraphTypeId];
  constructor(definition) {
    this[GraphTypeId] = definition;
  }
  get name() {
    return this[GraphTypeId].name;
  }
}
class NodeValue extends GraphValue {
  constructor(definition, tag) {
    super(definition);
    this.tag = tag;
  }
  /** The service this node was declared for. Only nodes declared with a `service` have one. */
  get service() {
    return this[GraphTypeId].service;
  }
  /** Replace this declaration, including every dependency on it, without acquiring its old wiring. */
  replace(replacement) {
    if (replacement instanceof NodeValue) {
      if (replacement.tag !== this.tag) throw new Error(`Cannot replace ${this.name} across tags`);
      return new ReplacementValue(this, replacement);
    }
    if (!isLayer(replacement)) throw new Error("A replacement must be a node or an Effect Layer");
    return new ReplacementValue(this, makeProvider({ name: this.name, layer: replacement, deps: [] }, this.tag));
  }
  /** Replace this single-service declaration with a partial mock backed by `Layer.mock`. */
  mock(implementation) {
    const service = this.service;
    if (!service) throw new Error(`Cannot mock layer node without a service: ${this.name}`);
    return new ReplacementValue(
      this,
      makeProvider(
        {
          service,
          layer: mock(service, implementation),
          deps: []
        },
        this.tag
      )
    );
  }
}
class ProviderNode extends NodeValue {
  /** Decorate the implementation while preserving its dependency wiring and service contract. */
  mapLayer(f) {
    const definition = this[GraphTypeId];
    if (definition.kind !== "layer") throw new Error(`Cannot map unbound layer node: ${this.name}`);
    return new ProviderNode(
      { ...definition, implementation: f(definition.implementation) },
      this.tag
    );
  }
}
class ReplacementValue {
  [ReplacementTypeId];
  constructor(source, target) {
    this[ReplacementTypeId] = { source, target };
  }
}
function tags(config) {
  const values = Object.fromEntries(Object.keys(config).map((name) => [name, makeTag(name)]));
  return {
    values,
    make: (name) => ((input) => makeProvider(input, values[name]))
  };
}
function make(input) {
  return makeProvider(input, input.tag);
}
function makeProvider(input, tag) {
  if (!isLayer(input.layer)) throw new Error("A layer node requires an Effect Layer");
  return new ProviderNode(
    {
      kind: "layer",
      name: input.service !== void 0 ? input.service.key : input.name,
      implementation: input.layer,
      dependencies: [...input.deps],
      service: input.service
    },
    tag
  );
}
function unbound(service, tag) {
  return new NodeValue({ kind: "unbound", name: service.key, service }, tag);
}
function group(dependencies) {
  return new GraphValue({ kind: "group", name: "group", dependencies: [...dependencies] });
}
function tagged(root, tag, replacements = []) {
  const targets = replacementTargets(replacements);
  const seen = /* @__PURE__ */ new Set();
  const found = [];
  const visit = (graph) => {
    if (seen.has(graph)) return;
    seen.add(graph);
    const replacement = targets.get(graph);
    if (replacement && replacement !== graph) return visit(replacement);
    if (graph instanceof NodeValue && graph.tag === tag) found.push(graph);
    const definition = graph[GraphTypeId];
    if (definition.kind !== "unbound") definition.dependencies.forEach(visit);
  };
  visit(root);
  return found;
}
function compile(root, options = {}) {
  return compileGraph(root, options.replacements ?? [], options.shared);
}
function compileChild(root, options) {
  const own = options.replacements ?? [];
  const rejected = own.find((item) => item[ReplacementTypeId].source.tag === options.host.tag);
  if (rejected) {
    throw new Error(
      `Cannot replace ${rejected[ReplacementTypeId].source.name} in a child graph: its host builds ${options.host.tag} nodes`
    );
  }
  return compileGraph(root, [...options.host.replacements ?? [], ...own], void 0, options.host);
}
function replacementTargets(replacements) {
  return new Map(
    replacements.map((item) => {
      const replacement = item[ReplacementTypeId];
      return [replacement.source, replacement.target];
    })
  );
}
function compileGraph(root, list, shared, host) {
  const replacements = replacementTargets(list);
  const makeDomain = (isShared) => ({
    shared: isShared,
    cache: /* @__PURE__ */ new Map(),
    definitions: /* @__PURE__ */ new Map()
  });
  const domains = { shared: makeDomain(true), local: makeDomain(false) };
  const stack = [];
  const resolveDefinition = (graph, domain) => {
    if (host && graph instanceof NodeValue && graph.tag === host.tag) return [borrow(graph, host.context)];
    const replacement = replacements.get(graph);
    if (replacement && replacement !== graph) return resolve(replacement, domain);
    const definition = graph[GraphTypeId];
    if (definition.kind === "group") return definition.dependencies.flatMap((dependency) => resolve(dependency, domain));
    if (definition.kind === "unbound") throw new Error(`Unbound layer node: ${definition.name}`);
    const dependencies = definition.dependencies.flatMap((dependency) => resolve(dependency, domain));
    const existing = domain.definitions.get(definition.implementation);
    if (!existing) {
      const node = {
        name: definition.name,
        implementation: definition.implementation,
        dependencies,
        shared: domain.shared
      };
      domain.definitions.set(definition.implementation, node);
      return [node];
    }
    if (existing.dependencies.length !== dependencies.length || existing.dependencies.some((dependency, index) => dependency !== dependencies[index])) {
      throw new Error(
        `Layer ${definition.name} is wired to different dependencies; use a distinct implementation Layer`
      );
    }
    return [existing];
  };
  const resolve = (graph, domain = domains.local) => {
    const current = domain.shared || shared !== void 0 && graph instanceof NodeValue && graph.tag === shared ? domains.shared : domains.local;
    const cached = current.cache.get(graph);
    if (cached) return cached;
    const cycle = stack.indexOf(graph);
    if (cycle !== -1) {
      throw new Error(
        `Cycle detected in layer graph: ${[...stack.slice(cycle), graph].map((item) => item.name).join(" -> ")}`
      );
    }
    stack.push(graph);
    const result = resolveDefinition(graph, current);
    stack.pop();
    current.cache.set(graph, result);
    return result;
  };
  const roots = resolve(root);
  return fromBuild((memoMap, scope) => {
    const local = shared === void 0 && host === void 0 ? memoMap : makeMemoMapUnsafe();
    const ambient = succeed(CurrentMemoMap, memoMap);
    const layers = /* @__PURE__ */ new Map();
    const build = (node) => {
      if (node.borrowed) return node.implementation;
      const cached = layers.get(node);
      if (cached) return cached;
      const dependencies = node.dependencies.map(build);
      const implementation = suspend(() => node.implementation.pipe(provide([ambient, ...dependencies])));
      const layer = fromBuild(
        (_, scope2) => trackRelease(node.name, scope2, () => buildContext(implementation, node.shared ? memoMap : local, scope2))
      );
      layers.set(node, layer);
      return layer;
    };
    return buildContext(
      roots.map(build).reduce((result, layer) => layer.pipe(provideMerge(result)), empty),
      memoMap,
      scope
    );
  });
}
function borrow(node, context) {
  const service = node[GraphTypeId].service;
  const value = service && getOrUndefined(context, service);
  if (service && value === void 0) {
    throw new Error(`Host context is missing ${node.name}; build it on the host before its children`);
  }
  return {
    name: node.name,
    // Side-effect-only host nodes (`service === undefined`) already ran on the host and expose no service output.
    implementation: service ? succeedContext(make$1(service, value)) : empty,
    dependencies: [],
    shared: false,
    borrowed: true
  };
}
function trackRelease(name, scope, build) {
  return gen(function* () {
    let settle = () => {
    };
    yield* addFinalizer(
      scope,
      sync(() => settle())
    );
    const result = yield* build();
    yield* addFinalizer(
      scope,
      sync(() => {
        settle = track(`layer ${name} releasing`);
      })
    );
    return result;
  });
}
class BuildResult extends Service$1()("@opencode/LayerNode/BuildResult") {
}
function buildContext(layer, memoMap, scope) {
  return buildWithMemoMap(
    layer.pipe(flatMap((context) => succeed(BuildResult, context))),
    memoMap,
    scope
  ).pipe(map(get(BuildResult)));
}

export { layerNode as LayerNode, compile, compileChild, group, make, tagged, tags, unbound };
