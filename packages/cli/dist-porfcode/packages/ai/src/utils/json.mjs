import { encodeSync, decodeUnknownSync, fromJsonString, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Json = fromJsonString(Unknown);
const decodeJson = decodeUnknownSync(Json);
const encodeJson = encodeSync(Json);

export { Json, decodeJson, encodeJson };
