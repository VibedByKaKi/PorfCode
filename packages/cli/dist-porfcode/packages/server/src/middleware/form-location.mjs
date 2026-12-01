import { Service as Service$1 } from '../../../core/src/instance/service.mjs';
import '../../../util/src/effect/app-node.mjs';
import '../../../util/src/effect/layer-node.mjs';
import '../../../core/src/instance.mjs';
import '../../../core/src/location.mjs';
import '../../../core/src/location-lifecycle.mjs';
import { Service as Service$2 } from '../../../core/src/location-service-map.mjs';
import { Service } from '../../../core/src/session.mjs';
import { InvalidRequestError, SessionNotFoundError, LocationNotFoundError } from '../../../protocol/src/errors.mjs';
import { requestRef, locationErrors, sessionInfo } from '../location.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, provide } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { RouteContext } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpRouter.mjs';
import { HttpServerRequest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { jsonUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { Service as Service$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiMiddleware.mjs';

class FormLocationMiddleware extends Service$3()("@opencode/HttpApiFormLocation", {
  error: [InvalidRequestError, SessionNotFoundError, LocationNotFoundError]
}) {
}
const formLocationLayer = effect(
  FormLocationMiddleware,
  gen(function* () {
    const sessions = yield* Service;
    const instances = yield* Service$1;
    const locations = yield* Service$2;
    return FormLocationMiddleware.of(
      (effect, options) => gen(function* () {
        const route = yield* RouteContext;
        if (route.params.sessionID === "global") {
          const request = yield* HttpServerRequest;
          return yield* effect.pipe(provide(locations.get(requestRef(request))), locationErrors);
        }
        const session = yield* sessionInfo(sessions, route.params.sessionID);
        if (options.endpoint.identifier === "session.form.list" && instances.live && !(yield* instances.live(session)))
          return jsonUnsafe({ data: [] });
        return yield* effect.pipe(instances.provide(session), locationErrors);
      })
    );
  })
);

export { FormLocationMiddleware, formLocationLayer };
