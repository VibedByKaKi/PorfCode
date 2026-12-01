import { isRecord } from './record.mjs';

function cliErrorMessage(input) {
  if (input instanceof Error && isRecord(input.cause) && "body" in input.cause) {
    const formatted = cliErrorMessage(input.cause.body);
    if (formatted) return formatted;
  }
  if (tagged(input, "CliError")) {
    if (typeof input.exitCode === "number") process.exitCode = input.exitCode;
    return field(input, "message") ?? "";
  }
  if (tagged(input, "AccountServiceError") || tagged(input, "AccountTransportError")) {
    return field(input, "message") ?? "";
  }
  const model = configData(input, "ProviderModelNotFoundError");
  if (model) {
    const suggestions = Array.isArray(model.suggestions) ? model.suggestions.filter((item) => typeof item === "string") : [];
    return [
      `Model not found: ${field(model, "providerID")}/${field(model, "modelID")}`,
      ...suggestions.length ? ["Did you mean: " + suggestions.join(", ")] : [],
      "Try: `opencode models` to list available models",
      "Or check your config (opencode.json) provider/model names"
    ].join("\n");
  }
  const provider = configData(input, "ProviderInitError");
  if (provider)
    return `Failed to initialize provider "${field(provider, "providerID")}". Check credentials and configuration.`;
  const json = configData(input, "ConfigJsonError");
  if (json) {
    const message = field(json, "message");
    return `Config file at ${field(json, "path")} is not valid JSON(C)` + (message ? `: ${message}` : "");
  }
  const directory = configData(input, "ConfigDirectoryTypoError");
  if (directory) {
    return `Directory "${field(directory, "dir")}" in ${field(directory, "path")} is not valid. Rename the directory to "${field(directory, "suggestion")}" or remove it. This is a common typo.`;
  }
  const frontmatter = configData(input, "ConfigFrontmatterError");
  if (frontmatter) return field(frontmatter, "message") ?? "";
  const invalid = configData(input, "ConfigInvalidError");
  if (invalid) {
    const path = field(invalid, "path");
    const message = field(invalid, "message");
    const issues = Array.isArray(invalid.issues) ? invalid.issues.filter((issue) => {
      return isRecord(issue) && typeof issue.message === "string" && Array.isArray(issue.path) && issue.path.every((item) => typeof item === "string");
    }) : [];
    return [
      `Configuration is invalid${path && path !== "config" ? ` at ${path}` : ""}` + (message ? `: ${message}` : ""),
      ...issues.map((issue) => "↳ " + issue.message + " " + issue.path.join("."))
    ].join("\n");
  }
  if (tagged(input, "UICancelledError") || named(input, "UICancelledError")) return "";
  return void 0;
}
function tagged(input, tag) {
  return isRecord(input) && input._tag === tag;
}
function named(input, name) {
  return isRecord(input) && (input.name === name || input._tag === name);
}
function configData(input, tag) {
  if (!isRecord(input)) return void 0;
  if (input.name === tag && isRecord(input.data)) return input.data;
  if (input._tag === tag) return input;
  return void 0;
}
function field(input, key) {
  return typeof input[key] === "string" ? input[key] : void 0;
}
function errorFormat(error) {
  if (error instanceof Error) {
    return error.stack ?? `${error.name}: ${error.message}`;
  }
  if (typeof error === "object" && error !== null) {
    try {
      const json = JSON.stringify(error, null, 2);
      if (json === "{}") {
        const str = String(error);
        if (str && str !== "[object Object]") return str;
        const ctor = error.constructor?.name;
        const prefix = ctor && ctor !== "Object" ? ctor : "Error";
        const names = Object.getOwnPropertyNames(error);
        return names.length === 0 ? `${prefix} (no message)` : `${prefix} { ${names.join(", ")} }`;
      }
      return json;
    } catch {
      return "Unexpected error (unserializable)";
    }
  }
  return String(error);
}
function errorMessage(error) {
  if (error instanceof Error) {
    if (error.message) return error.message;
    if (error.name) return error.name;
  }
  if (isRecord(error) && typeof error.message === "string" && error.message) {
    return error.message;
  }
  if (isRecord(error) && isRecord(error.data) && typeof error.data.message === "string" && error.data.message) {
    return error.data.message;
  }
  const text = String(error);
  if (text && text !== "[object Object]") return text;
  const formatted = errorFormat(error);
  if (formatted) return formatted;
  return "unknown error";
}

export { cliErrorMessage, errorFormat, errorMessage };
