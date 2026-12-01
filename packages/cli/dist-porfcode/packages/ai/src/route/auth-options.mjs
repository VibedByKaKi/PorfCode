import * as AuthOptions from "./auth-options.mjs";
import { none, config, optional } from './auth.mjs';

const apiKey = (options, envVar, apply) => {
  if ("auth" in options && options.auth) return options.auth;
  const key = "apiKey" in options ? options.apiKey : void 0;
  if (key === false) return none;
  return apply(
    (Array.isArray(envVar) ? envVar : [envVar]).reduce(
      (auth, name) => auth.orElse(config(name)),
      optional(key, "apiKey")
    )
  );
};
const bearer = (options, envVar) => apiKey(options, envVar, (credential) => credential.bearer());

export { apiKey, bearer };
