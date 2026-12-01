function stateDiagramStartMarkerId(scope) {
  return scope ? `${scope}.__start` : "__start";
}
function stateDiagramEndMarkerId(scope) {
  return scope ? `${scope}.__end` : "__end";
}
function stateDiagramMarkerId(position, scope) {
  return position === "from" ? stateDiagramStartMarkerId(scope) : stateDiagramEndMarkerId(scope);
}
function normalizeStateDiagramEndpoint(value, position, scope) {
  return value === "[*]" ? stateDiagramMarkerId(position, scope) : value;
}

export { normalizeStateDiagramEndpoint, stateDiagramEndMarkerId, stateDiagramMarkerId, stateDiagramStartMarkerId };
