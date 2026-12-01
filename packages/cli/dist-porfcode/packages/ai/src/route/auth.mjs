import * as Auth from "./auth.mjs";
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, AuthenticationError } from '../schema/errors.mjs';
import { isRedacted, value, make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';
import { isConfig, option, Redacted } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Config.mjs';
import { succeed, catch as catch_, flatMap, gen, fail, mapError, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { remove as remove$1, setAll } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

class MissingCredentialError extends Error {
  constructor(source, message = `Missing auth credential: ${source}`) {
    super(message);
    this.source = source;
  }
  _tag = "MissingCredentialError";
}
const credential = (load) => {
  const self = {
    load,
    orElse: (that) => credential(load.pipe(catch_(() => that.load))),
    bearer: () => fromCredential(self, (secret) => ({ authorization: `Bearer ${secret}` })),
    header: (name) => fromCredential(self, (secret) => ({ [name]: secret })),
    pipe: (f) => f(self)
  };
  return self;
};
const auth = (apply) => {
  const self = {
    apply,
    andThen: (that) => auth((input) => apply(input).pipe(flatMap((headers2) => that.apply({ ...input, headers: headers2 })))),
    orElse: (that) => auth((input) => apply(input).pipe(catch_(() => that.apply(input)))),
    pipe: (f) => f(self)
  };
  return self;
};
const fromCredential = (source, render) => auth(
  (input) => source.load.pipe(map((secret) => setAll(input.headers, render(value(secret)))))
);
const secretEffect = (secret, source) => {
  const redacted = typeof secret === "string" ? make(secret) : secret;
  if (value(redacted) === "") return fail(new MissingCredentialError(source));
  return succeed(redacted);
};
const credentialFromSecret = (secret, source) => {
  if (typeof secret === "string" || isRedacted(secret)) return credential(secretEffect(secret, source));
  return credential(
    gen(function* () {
      return yield* secretEffect(yield* secret, source);
    })
  );
};
const optional = (secret, source = "optional value") => secret === void 0 ? credential(fail(new MissingCredentialError(source))) : credentialFromSecret(secret, source);
const config = (name) => credential(
  gen(function* () {
    const secret = yield* option(Redacted(name));
    if (isSome(secret) && value(secret.value) !== "") return secret.value;
    return yield* fail(new MissingCredentialError(name, `${name} is not set`));
  })
);
const effect = (load) => credential(load);
const none = auth((input) => succeed(input.headers));
const remove = (name) => auth((input) => succeed(remove$1(input.headers, name)));
const custom = (apply) => auth(apply);
const credentialInput = (source) => typeof source === "string" || isRedacted(source) || isConfig(source) ? credentialFromSecret(source, "value") : source;
function bearer(source) {
  return credentialInput(source).bearer();
}
function header(name, source) {
  if (source === void 0) {
    return (next) => credentialInput(next).header(name);
  }
  return credentialInput(source).header(name);
}
function bearerHeader(name, source) {
  const render = (input) => fromCredential(credentialInput(input), (secret) => ({ [name]: `Bearer ${secret}` }));
  return render;
}
const toAIError = (error) => {
  if (error instanceof AIError) return error;
  const message = error instanceof MissingCredentialError ? error.message : `Failed to resolve auth config: ${error.message}`;
  return new AIError({ reason: new AuthenticationError({ message, cause: error }) });
};
const toEffect = (input) => (authInput) => input.apply(authInput).pipe(mapError(toAIError));

export { MissingCredentialError, bearer, bearerHeader, config, custom, effect, header, none, optional, remove, toEffect };
