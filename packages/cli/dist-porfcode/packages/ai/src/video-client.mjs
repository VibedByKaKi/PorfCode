import * as VideoClient from "./video-client.mjs";
import './schema/ids.mjs';
import './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import { AIError, UnsupportedOperationError } from './schema/errors.mjs';
import { flatMap, fail, map, orDie } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decodeID = (token) => decodeUnknownEffect(String)(token).pipe(orDie);
const make = (execute) => {
  const attach = (model, id) => model.route.attach(model, id, execute);
  return {
    start: (request) => request.model.route.start(request, execute).pipe(
      // The token, not the snapshot id, is what `status` and `result` decode; `VideoModel.fromRoute` makes it a string.
      flatMap((generation) => decodeID(generation.token)),
      map((id) => ({ id }))
    ),
    status: (model, id) => attach(model, id).pipe(
      flatMap((route) => route.status),
      map((snapshot) => ({ status: snapshot.status, reason: snapshot.reason, progress: snapshot.progress }))
    ),
    result: (model, id) => attach(model, id).pipe(flatMap((route) => route.result)),
    cancel: (model, id) => attach(model, id).pipe(
      flatMap(
        (route) => route.cancel ?? fail(
          new AIError({
            reason: new UnsupportedOperationError({
              operation: "video.cancel",
              provider: model.provider,
              route: model.route.id,
              message: `${model.provider}/${model.route.id} has no way to cancel a video generation`
            })
          })
        )
      )
    )
  };
};

export { make };
