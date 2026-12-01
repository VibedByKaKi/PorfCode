import * as BedrockAuth from "./bedrock-auth.mjs";
import { AwsV4Signer } from '../../../../../node_modules/.bun/aws4fetch@1.0.20/node_modules/aws4fetch/dist/aws4fetch.esm.mjs';
import { bearer, custom } from '../../route/auth.mjs';
import '../../schema/ids.mjs';
import '../../schema/options.mjs';
import '../../schema/messages.mjs';
import '../../schema/events.mjs';
import { AIError, AuthenticationError } from '../../schema/errors.mjs';
import { errorText, invalidRequest } from '../shared.mjs';
import { tryPromise, gen, isEffect } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { set, setAll } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/Headers.mjs';

const defaultChain = (options) => tryPromise({
  try: async () => {
    const { fromNodeProviderChain } = await import('../../../../../node_modules/.bun/@aws-sdk_credential-providers@3.1057.0/node_modules/@aws-sdk/credential-providers/dist-es/index.mjs');
    const identity = await fromNodeProviderChain({ ignoreCache: true, profile: options.profile })();
    return {
      region: options.region,
      accessKeyId: identity.accessKeyId,
      secretAccessKey: identity.secretAccessKey,
      ...identity.sessionToken === void 0 ? {} : { sessionToken: identity.sessionToken }
    };
  },
  catch: (error) => new AIError({
    reason: new AuthenticationError({
      message: `AWS default credential chain failed: ${errorText(error)}`,
      cause: error
    })
  })
});
const signRequest = (input) => tryPromise({
  try: async () => {
    const signed = await new AwsV4Signer({
      url: input.url,
      method: "POST",
      headers: Object.entries(input.headers),
      body: input.body,
      region: input.credentials.region,
      accessKeyId: input.credentials.accessKeyId,
      secretAccessKey: input.credentials.secretAccessKey,
      sessionToken: input.credentials.sessionToken,
      service: input.service
    }).sign();
    return Object.fromEntries(signed.headers.entries());
  },
  catch: (error) => invalidRequest(
    `${input.name} SigV4 signing failed: ${error instanceof Error ? error.message : String(error)}`
  )
});
const sigV4 = (source, options = {}) => custom((input) => {
  return gen(function* () {
    if (!source) {
      return yield* invalidRequest(
        `${options.name ?? "Bedrock Converse"} requires either route bearer auth or AWS credentials configured on the route`
      );
    }
    const credentials = isEffect(source) ? yield* source : source;
    const headersForSigning = set(input.headers, "content-type", "application/json");
    const signed = yield* signRequest({
      url: input.url,
      body: input.body,
      headers: headersForSigning,
      credentials,
      service: options.service ?? "bedrock",
      name: options.name ?? "Bedrock Converse"
    });
    return setAll(headersForSigning, signed);
  });
});
const auth = sigV4(void 0);
const resolveRegion = (input) => input.region ?? input.credentials?.region ?? process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1";
const resolveAuth = (input, region, options = {}) => {
  const apiKey = options.mode === "sigv4" ? void 0 : input.apiKey ?? process.env.AWS_BEARER_TOKEN_BEDROCK;
  if (apiKey !== void 0) return bearer(apiKey);
  if (input.credentials !== void 0) return sigV4({ ...input.credentials, region }, options);
  return sigV4(defaultChain({ region, profile: input.profile }), options);
};

export { auth, defaultChain, resolveAuth, resolveRegion, sigV4 };
