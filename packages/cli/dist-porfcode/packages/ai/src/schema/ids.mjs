import { String, brand } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const RouteID = String;
const ModelID = String.pipe(brand("AI.ModelID"));
const ProviderID = String.pipe(brand("AI.ProviderID"));
const ContentBlockID = String;
const ToolCallID = String;

export { ContentBlockID, ModelID, ProviderID, RouteID, ToolCallID };
