import * as Node from "./app-node.mjs";
import { tags as tags$1 } from './layer-node.mjs';

const tags = tags$1({
  location: ["global"],
  global: []
});
const makeGlobalNode = tags.make("global");
const makeLocationNode = tags.make("location");

export { makeGlobalNode, makeLocationNode, tags };
