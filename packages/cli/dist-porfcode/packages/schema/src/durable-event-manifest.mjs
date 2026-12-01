import * as DurableEventManifest from "./durable-event-manifest.mjs";
import { durableMap } from './event.mjs';
import { Event } from './worktree.mjs';
import { DurableDefinitions } from './session-event.mjs';

const Durable = durableMap([...DurableDefinitions, Event.Resolved]);

export { Durable };
