function hasConnectedProvider(input) {
  if (input.integrations.some((integration) => integration.connections.length > 0)) return true;
  const providers = new Set(input.providers.map((provider) => provider.id));
  return input.models.some(
    (model) => model.providerID !== "opencode" && model.status !== "deprecated" && providers.has(model.providerID)
  );
}

export { hasConnectedProvider };
