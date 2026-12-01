import * as Token from "./token.mjs";
const CHARS_PER_TOKEN = 4;
const estimate = (input) => Math.max(0, Math.round(input.length / CHARS_PER_TOKEN));

export { estimate };
