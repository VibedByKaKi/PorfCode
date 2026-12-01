import { makeDefaultApi } from '../../protocol/src/api.mjs';
import { LocationMiddleware } from './location.mjs';
import { FormLocationMiddleware } from './middleware/form-location.mjs';
import { SessionLocationMiddleware } from './middleware/session-location.mjs';

const Api = makeDefaultApi({
  locationMiddleware: LocationMiddleware,
  // FormLocationMiddleware contains the temporary `sessionID === "global"` MCP elicitation hack.
  // Do not use that sentinel with general session APIs.
  formLocationMiddleware: FormLocationMiddleware,
  sessionLocationMiddleware: SessionLocationMiddleware
});

export { Api };
