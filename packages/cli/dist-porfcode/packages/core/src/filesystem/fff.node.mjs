import * as Fff from "./fff.node.mjs";
import { bind } from './fff.mjs';

const { FileFinder } = await import('../../../../node_modules/.bun/@ff-labs_fff-node@0.10.5/node_modules/@ff-labs/fff-node/dist/index.mjs').catch(() => ({ FileFinder: void 0 }));
const adapter = bind(FileFinder, "fff unavailable on node runtime");
const available = adapter.available;
const create = adapter.create;

export { available, create };
