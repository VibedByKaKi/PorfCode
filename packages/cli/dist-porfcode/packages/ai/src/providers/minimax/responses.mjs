import { configure } from '../minimax.mjs';
import { toConfig } from '../settings.mjs';

const model = (modelID, settings) => configure(toConfig(settings)).responses(modelID);

export { model };
