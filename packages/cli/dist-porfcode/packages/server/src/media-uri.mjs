const CAPABILITIES_HEADER = "x-opencode-capabilities";
const MEDIA_URI_CAPABILITY = "experimental-media-uri";
const wantsMediaRefs = (request) => request.headers[CAPABILITIES_HEADER]?.split(",").some(
  (token) => token.trim().toLowerCase() === MEDIA_URI_CAPABILITY
) ?? false;

export { wantsMediaRefs };
