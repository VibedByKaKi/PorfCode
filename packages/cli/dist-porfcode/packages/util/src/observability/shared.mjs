let generated;
function runID() {
  generated ??= crypto.randomUUID().slice(0, 8);
  return generated;
}

export { runID };
