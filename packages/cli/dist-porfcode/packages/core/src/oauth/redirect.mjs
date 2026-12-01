import * as OauthRedirect from "./redirect.mjs";
import { flatMap, asVoid, gen, fail as fail$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fail, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';

const submit = (input) => (text) => pasted(text, input.state).pipe(
  flatMap(
    (result) => "error" in result ? fail(input.callback, new Error(result.error)) : succeed(input.callback, input.received(result.code, result.params, result.url))
  ),
  asVoid
);
const pasted = (text, state) => gen(function* () {
  const url = URL.parse(text.trim());
  if (!url) return yield* fail$1(new Error("Paste the full URL from the browser's address bar"));
  const params = url.searchParams;
  if (params.get("state") !== state) return yield* fail$1(new Error("This URL belongs to a different sign-in"));
  const error = params.get("error_description") ?? params.get("error");
  if (error) return { params, error };
  const code = params.get("code");
  if (!code) return yield* fail$1(new Error("The URL does not contain an authorization code"));
  return { url, params, code };
});

export { pasted, submit };
