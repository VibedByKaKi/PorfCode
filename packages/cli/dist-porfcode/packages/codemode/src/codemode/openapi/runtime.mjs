import '../tool-error.mjs';
import { decodeUnknownOption, fromJsonString, Unknown } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

decodeUnknownOption(fromJsonString(Unknown));
