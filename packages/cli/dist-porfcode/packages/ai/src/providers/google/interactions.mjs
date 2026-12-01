import { configure } from '../google.mjs';
import { toConfig } from '../settings.mjs';

const model = (modelID, settings) => configure(toConfig(settings)).interactions(modelID);

export { model };
