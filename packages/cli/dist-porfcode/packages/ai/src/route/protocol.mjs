import * as Protocol from "./protocol.mjs";
import { flattenRequest } from '../protocols/shared.mjs';
import { fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const make = (input) => input.namespaces ? input : { ...input, body: { ...input.body, from: (request) => input.body.from(flattenRequest(request)) } };
const jsonEvent = (schema) => fromJsonString(schema);

export { jsonEvent, make };
