import { UnauthorizedError } from '../errors.mjs';
import { Service } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiMiddleware.mjs';

class Authorization extends Service()("@opencode/HttpApiAuthorization", {
  error: UnauthorizedError
}) {
}

export { Authorization };
