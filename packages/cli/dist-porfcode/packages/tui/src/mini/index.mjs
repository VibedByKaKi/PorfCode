import { runInteractiveDeferredMode } from './runtime.mjs';

async function runMiniFrontend(input) {
  await runInteractiveDeferredMode(input);
}

export { runMiniFrontend };
