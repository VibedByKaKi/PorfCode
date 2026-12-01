import * as Snapshot from "./snapshot.mjs";
import { String, brand, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.pipe(brand("Snapshot.ID"), annotate({ identifier: "Snapshot.ID" }));

export { ID };
