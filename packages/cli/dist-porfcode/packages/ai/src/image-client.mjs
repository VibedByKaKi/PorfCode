import * as ImageClient from "./image-client.mjs";
import { operations, notQueued } from './media-client.mjs';
import './schema/ids.mjs';
import './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import { AIError, UnsupportedOperationError } from './schema/errors.mjs';
import { flatMap, fail, map, orDie } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const responseEvents = (response) => [
  ...response.images.map((image, index) => ({ type: "image", index, image })),
  { type: "finish", usage: response.usage, providerMetadata: response.providerMetadata }
];
const decodeID = (token) => decodeUnknownEffect(String)(token).pipe(orDie);
const make = (execute) => {
  const media = operations(execute, {
    modality: "image",
    responseEvents
  });
  const attach = (model, id, operation) => {
    if (model.route.kind !== "queued") return fail(notQueued("image", model.route, operation));
    return model.route.attach(model, id, execute);
  };
  return {
    generate: media.generate,
    stream: media.stream,
    start: (request) => media.start(request).pipe(
      // The token, not the snapshot id, is what `status` and `result` decode; `ImageModel.fromRoute` makes it a string.
      flatMap((generation) => decodeID(generation.token)),
      map((id) => ({ id }))
    ),
    status: (model, id) => attach(model, id, "status").pipe(
      flatMap((route) => route.status),
      map((snapshot) => ({ status: snapshot.status, reason: snapshot.reason, progress: snapshot.progress }))
    ),
    result: (model, id) => attach(model, id, "result").pipe(flatMap((route) => route.result)),
    cancel: (model, id) => attach(model, id, "cancel").pipe(
      flatMap(
        (route) => route.cancel ?? fail(
          new AIError({
            reason: new UnsupportedOperationError({
              operation: "image.cancel",
              provider: model.provider,
              route: model.route.id,
              message: `${model.provider}/${model.route.id} has no way to cancel an image generation`
            })
          })
        )
      )
    )
  };
};

export { make };
