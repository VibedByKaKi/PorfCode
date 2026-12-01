import { Json } from './json.mjs';
import { isRecord } from './record.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const decodeJson = decodeUnknownOption(Json);
function providerCodes(value) {
  const decoded = typeof value === "string" ? getOrUndefined(decodeJson(value)) : value;
  if (!isRecord(decoded)) return [];
  const error = isRecord(decoded.error) ? decoded.error : void 0;
  const inner = error && isRecord(error.innererror) ? error.innererror : void 0;
  const metadata = error && isRecord(error.metadata) ? error.metadata : void 0;
  const response = isRecord(decoded.response) ? decoded.response : void 0;
  const responseError = response && isRecord(response.error) ? response.error : void 0;
  const exception = isRecord(decoded.exception) ? decoded.exception : void 0;
  return [
    decoded.code,
    ...awsErrorType(decoded.__type),
    ...awsErrorType(decoded.code),
    decoded.error_type,
    error?.code,
    error?.type,
    error?.status,
    error?.error_type,
    // Google `google.rpc.ErrorInfo` details carry the specific reason.
    ...Array.isArray(error?.details) ? error.details.map((detail) => isRecord(detail) ? detail.reason : void 0) : [],
    inner?.code,
    metadata?.error_type,
    responseError?.code,
    response?.error_type,
    exception?.type
  ].filter((value2) => typeof value2 === "string");
}
function awsErrorType(value) {
  return typeof value === "string" ? [value.replace(/:.*/s, "").replace(/^[^#]*#/, "")] : [];
}

export { awsErrorType, providerCodes };
