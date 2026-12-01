import * as LLM from "./llm.mjs";
import { Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const FinishReason = Literals(["stop", "length", "tool-calls", "content-filter", "error", "unknown"]);

export { FinishReason };
