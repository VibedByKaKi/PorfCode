import * as OpenCode from "./client.mjs";
import { make as make$2 } from '../shared-events.mjs';
import { make as make$1 } from './generated/client.mjs';
import { makeRpc } from './rpc.mjs';

function make(options) {
  const raw = make$1(options);
  const events = make$2((signal, onActivity) => raw.event.subscribe(void 0, { signal, onActivity }));
  return {
    ...raw,
    rpc: Object.assign(makeRpc(raw, events), raw.rpc),
    event: events
  };
}

export { client as OpenCode, make };
