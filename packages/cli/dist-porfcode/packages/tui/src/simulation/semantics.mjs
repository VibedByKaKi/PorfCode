const key = Symbol.for("opencode.simulation.semantics");
const bind = (definition) => (renderable) => {
  Object.defineProperty(renderable, key, { value: definition, configurable: true });
};
const SimulationSemantics = { bind };

export { SimulationSemantics };
