import { Service as Service$1 } from '../../../core/src/instance/service.mjs';
import { Service } from '../../../core/src/session.mjs';
import { InvalidRequestError, SessionNotFoundError, LocationNotFoundError } from '../../../protocol/src/errors.mjs';
import { sessionInfo, locationErrors } from '../location.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { RouteContext } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpRouter.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiMiddleware.mjs';

class SessionLocationMiddleware extends Service$2()("@opencode/HttpApiSessionLocation", {
  error: [InvalidRequestError, SessionNotFoundError, LocationNotFoundError]
}) {
}
const sessionLocationLayer = effect(
  SessionLocationMiddleware,
  gen(function* () {
    const sessions = yield* Service;
    const instances = yield* Service$1;
    return SessionLocationMiddleware.of(
      (effect) => gen(function* () {
        const route = yield* RouteContext;
        const session = yield* sessionInfo(sessions, route.params.sessionID);
        return yield* effect.pipe(instances.provide(session), locationErrors);
      })
    );
  })
);

export { SessionLocationMiddleware, sessionLocationLayer };
