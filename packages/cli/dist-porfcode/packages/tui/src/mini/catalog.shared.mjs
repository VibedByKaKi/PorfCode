function location(ref) {
  return {
    location: {
      directory: ref.directory
    }
  };
}
function defaultCost(model) {
  const picked = model.cost.find((cost) => cost.tier === void 0) ?? model.cost[0];
  if (!picked) return;
  return model.cost.every((cost) => cost.input === 0) ? 0 : picked.input;
}
function runAgent(input) {
  return {
    id: input.id,
    name: input.name,
    description: input.description,
    color: input.color,
    mode: input.mode,
    hidden: input.hidden
  };
}
function runCommand(input) {
  return {
    name: input.name,
    description: input.description
  };
}
function runProviders(providers, models) {
  const grouped = /* @__PURE__ */ new Map();
  for (const provider of providers) {
    grouped.set(provider.id, {
      id: provider.id,
      name: provider.name,
      models: {}
    });
  }
  for (const model of models) {
    const provider = grouped.get(model.providerID) ?? {
      id: model.providerID,
      name: model.providerID,
      models: {}
    };
    const cost = defaultCost(model);
    provider.models[model.id] = {
      name: model.name,
      cost: cost === void 0 ? void 0 : { input: cost },
      limit: { context: model.limit.context },
      status: model.status,
      variants: Object.fromEntries((model.variants ?? []).map((variant) => [variant.id, {}]))
    };
    grouped.set(provider.id, provider);
  }
  return [...grouped.values()];
}
async function loadRunAgents(sdk, ref, signal) {
  const result = await sdk.agent.list(location(ref), ...requestOptions(signal));
  return result.data.map(runAgent);
}
async function loadRunCommands(sdk, ref, signal) {
  const commands = await sdk.command.list(location(ref), ...requestOptions(signal));
  return commands.data.map(runCommand);
}
async function loadRunReferences(sdk, ref, signal) {
  const result = await sdk.reference.list(location(ref), ...requestOptions(signal));
  return result.data.filter((reference) => !reference.hidden);
}
async function loadRunProviders(sdk, ref, signal) {
  const [providers, models] = await Promise.all([
    sdk.provider.list(location(ref), ...requestOptions(signal)),
    sdk.model.list(location(ref), ...requestOptions(signal))
  ]);
  return runProviders([...providers.data], [...models.data]);
}
function requestOptions(signal) {
  return signal ? [{ signal }] : [];
}

export { loadRunAgents, loadRunCommands, loadRunProviders, loadRunReferences, requestOptions, runProviders };
