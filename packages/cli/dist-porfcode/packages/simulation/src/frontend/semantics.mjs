const key = Symbol.for("opencode.simulation.semantics");
const bind = (definition) => (renderable) => {
  Object.defineProperty(renderable, key, { value: definition, configurable: true });
};
const read = (renderable) => renderable[key];
const SimulationSemantics = { bind, read };

export { SimulationSemantics, read };
