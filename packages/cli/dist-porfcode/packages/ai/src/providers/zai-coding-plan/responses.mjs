import { configure } from '../zai-coding-plan.mjs';
import { toConfig } from '../settings.mjs';

const model = (modelID, settings) => configure(toConfig(settings)).responses(modelID);

export { model };
