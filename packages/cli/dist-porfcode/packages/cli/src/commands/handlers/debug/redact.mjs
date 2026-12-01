const secretName = /(?:api.?key|secret|password|token$|authorization$|cookie$|credential|private.?key)/i;
function redactConfig(value, headers = false) {
  if (Array.isArray(value)) return value.map((item) => redactConfig(item, headers));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (typeof item === "string" && (headers || secretName.test(key))) return [key, "***"];
      if (typeof item === "string" && /^https?:\/\//i.test(item)) {
        if (!URL.canParse(item)) return [key, "***"];
        const url = new URL(item);
        if (url.username || url.password || [...url.searchParams.keys()].some((name) => secretName.test(name)))
          return [key, "***"];
      }
      return [key, redactConfig(item, headers || key.toLowerCase() === "headers")];
    })
  );
}

export { redactConfig };
