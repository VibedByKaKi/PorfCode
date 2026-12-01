import * as ToolSearch from "./search.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import '../../../util/src/process.mjs';
import { typeFollowing } from '../environment/files.mjs';
import '../environment/environment.mjs';
import { DEFAULT_SEARCH_TIMEOUT_MS } from '../filesystem.mjs';
import { void as void_, fail, catchTag, timeoutOrElse, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const available = (environment) => environment.rg ? void_ : fail(new ToolFailure({ message: `Search is not available on ${environment.id} yet.` }));
const pathType = (files, absolute, display) => typeFollowing(files, absolute).pipe(
  catchTag(
    "Environment.NotFound",
    () => fail(new ToolFailure({ message: `Search path does not exist: ${display}` }))
  )
);
const bounded = (limit, search) => search(limit + 1).pipe(
  timeoutOrElse({
    duration: DEFAULT_SEARCH_TIMEOUT_MS,
    orElse: () => fail(
      new ToolFailure({
        message: `Search timed out after ${DEFAULT_SEARCH_TIMEOUT_MS / 1e3} seconds. Consider using a more specific path or pattern.`
      })
    )
  }),
  map((items) => ({ items: items.slice(0, limit), truncated: items.length > limit }))
);

export { available, bounded, pathType };
