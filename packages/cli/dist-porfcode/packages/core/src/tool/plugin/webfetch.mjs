import * as WebFetchTool from "./webfetch.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { isTextual } from '../../mime.mjs';
import { Service, invocation, site } from '../../permission.mjs';
import { MAX_MARKDOWN_BYTES, convertHTMLToMarkdown } from '../html-markdown.mjs';
import { collectBoundedResponseBody } from '../http-body.mjs';
import { Parser } from '../../../../../node_modules/.bun/htmlparser2@8.0.2/node_modules/htmlparser2/lib/esm/Parser.mjs';
import { Finite, isGreaterThan, isLessThanOrEqualTo, Struct, optionalKey, Literals, withDecodingDefaultKey, String as String$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, try as try_, catchIf, fail, timeoutOrElse, mapError, orDie, succeed, provideService, flatMap } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { seconds } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { RequestInit } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { filterStatusOk } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { isHttpClientError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { get, setHeaders } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';

const name = "webfetch";
const MAX_RESPONSE_BYTES = MAX_MARKDOWN_BYTES;
const DEFAULT_TIMEOUT_SECONDS = 30;
const MAX_TIMEOUT_SECONDS = 120;
const description = `Fetch content from an HTTP or HTTPS URL and return it as text, markdown, or HTML. Markdown is the default.

Use a more targeted tool when one is available. This tool is read-only. Large text results may be replaced with a preview while the complete output is retained in managed storage.`;
const Timeout = Finite.check(isGreaterThan(0), isLessThanOrEqualTo(MAX_TIMEOUT_SECONDS));
const Input = Struct({
  url: String$1.annotate({ description: "The HTTP or HTTPS URL to fetch content from" }),
  format: Literals(["text", "markdown", "html"]).annotate({ description: "The format to return the content in. Defaults to markdown." }).pipe(withDecodingDefaultKey(succeed("markdown"))),
  timeout: optionalKey(Timeout).annotate({
    description: `Optional timeout in seconds (maximum: ${MAX_TIMEOUT_SECONDS})`
  })
});
const Output = Struct({
  contentType: String$1,
  output: String$1
});
const acceptHeader = (format) => {
  switch (format) {
    case "markdown":
      return "text/markdown;q=1.0, text/x-markdown;q=0.9, text/plain;q=0.8, text/html;q=0.7, */*;q=0.1";
    case "text":
      return "text/plain;q=1.0, text/markdown;q=0.9, text/html;q=0.8, */*;q=0.1";
    case "html":
      return "text/html;q=1.0, application/xhtml+xml;q=0.9, text/plain;q=0.8, text/markdown;q=0.7, */*;q=0.1";
  }
};
const headers = (format, userAgent) => ({
  "User-Agent": userAgent,
  Accept: acceptHeader(format),
  "Accept-Language": "en-US,en;q=0.9"
});
const openCodeUserAgent = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OpenCode-User/1.0; +https://opencode.ai";
const isCloudflareChallenge = (error) => {
  if (!isHttpClientError(error) || error.reason._tag !== "StatusCodeError") return false;
  const response = error.reason.response;
  return response.status === 403 && response.headers["cf-mitigated"] === "challenge";
};
const request = (url, format, userAgent = openCodeUserAgent) => get(url).pipe(setHeaders(headers(format, userAgent)));
const assertHttpUrl = (url) => {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("URL must use http:// or https://");
  if (url.username || url.password) throw new Error("URL must not include credentials");
};
const MAX_REDIRECTS = 10;
const redirectStatuses = /* @__PURE__ */ new Set([301, 302, 303, 307, 308]);
const execute = (http, check, url, format, userAgent = openCodeUserAgent, redirects = 0) => http.execute(request(url, format, userAgent)).pipe(
  provideService(RequestInit, { redirect: "manual" }),
  flatMap((response) => {
    const location = response.headers.location;
    if (!redirectStatuses.has(response.status) || !location) return filterStatusOk(response);
    if (redirects >= MAX_REDIRECTS) return fail(new Error(`Too many redirects (more than ${MAX_REDIRECTS})`));
    return gen(function* () {
      const next = yield* try_({
        try: () => {
          const target = new URL(location, url);
          assertHttpUrl(target);
          target.hash = "";
          return target.href;
        },
        catch: (error) => error instanceof Error ? error : new Error(String(error))
      });
      yield* check(next);
      return yield* execute(http, check, next, format, userAgent, redirects + 1);
    });
  })
);
const collectBody = (response) => collectBoundedResponseBody(
  response,
  MAX_RESPONSE_BYTES,
  () => new Error(`Response too large (exceeds ${MAX_RESPONSE_BYTES} byte limit)`)
);
const mimeFrom = (contentType) => contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
const isImageAttachment = (mime) => mime.startsWith("image/") && mime !== "image/svg+xml" && mime !== "image/vnd.fastbidsheet";
const convert = (content, contentType, format) => {
  if (!contentType.includes("text/html")) return content;
  if (format === "markdown") return convertHTMLToMarkdown(content);
  if (format === "text") return extractTextFromHTML(content);
  return content;
};
const Plugin = {
  id: "opencode.tool.webfetch",
  effect: fn("WebFetchTool.Plugin")(function* (ctx) {
    const http = yield* HttpClient;
    const permission = yield* Service;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: { codemode: false },
        description,
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          const url = input.url.split("#")[0];
          yield* try_({
            try: () => assertHttpUrl(new URL(url)),
            catch: (error) => error
          });
          yield* permission.assert({
            action: name,
            resources: [url],
            save: site(url),
            metadata: input,
            ...invocation(context)
          });
          const { body, contentType } = yield* gen(function* () {
            const check = (next) => permission.assertNotDenied({
              action: name,
              resources: [next],
              metadata: { ...input, url: next },
              ...invocation(context)
            });
            const response = yield* execute(http, check, url, input.format).pipe(
              catchIf(isCloudflareChallenge, () => execute(http, check, url, input.format, "opencode"))
            );
            const contentType2 = response.headers["content-type"] || "";
            const mime = mimeFrom(contentType2);
            if (isImageAttachment(mime))
              return yield* fail(new Error(`Unsupported fetched image content type: ${mime}`));
            if (!isTextual(mime))
              return yield* fail(new Error(`Unsupported fetched file content type: ${mime}`));
            return { body: yield* collectBody(response), contentType: contentType2 };
          }).pipe(
            timeoutOrElse({
              duration: seconds(input.timeout ?? DEFAULT_TIMEOUT_SECONDS),
              orElse: () => fail(new Error("Request timed out"))
            })
          );
          const content = new TextDecoder().decode(body);
          const output = yield* try_({
            try: () => convert(content, contentType, input.format),
            catch: (error) => error
          });
          return { output: { contentType, output }, content: output, metadata: { contentType } };
        }).pipe(mapError((error) => new ToolFailure({ message: `Unable to fetch ${input.url}`, error })))
      })
    ).pipe(orDie);
  })
};
function extractTextFromHTML(html) {
  let text = "";
  let skipDepth = 0;
  const parser = new Parser({
    onopentag(name2) {
      if (skipDepth > 0 || ["script", "style", "noscript", "iframe", "object", "embed"].includes(name2)) skipDepth++;
    },
    ontext(input) {
      if (skipDepth === 0) text += input;
    },
    onclosetag() {
      if (skipDepth > 0) skipDepth--;
    }
  });
  parser.write(html);
  parser.end();
  return text.trim();
}

export { DEFAULT_TIMEOUT_SECONDS, Input, MAX_REDIRECTS, MAX_RESPONSE_BYTES, MAX_TIMEOUT_SECONDS, Plugin, convertHTMLToMarkdown, description, extractTextFromHTML, name };
