import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import path__default from 'path';
import { parseSlashHead } from './parse.mjs';
import { measureEditText2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

async function directoryAutocomplete(file, location, query, home) {
  const search = directoryAutocompleteSearch(query, location.directory, home);
  const result = await file.list({ location, path: search.directory });
  const exact = directoryAutocompleteExactValue(query, search);
  return [
    ...exact ? [{ value: exact, absolute: search.directory }] : [],
    ...result.data.filter((item) => item.type === "directory").map((item) => path__default.resolve(result.location.directory, item.path)).filter((absolute) => directoryAutocompleteMatches(path__default.basename(absolute), search.query)).map((absolute) => ({
      value: directoryAutocompleteResultValue(path__default.basename(absolute) + "/", search),
      absolute
    }))
  ];
}
function slashArgumentAutocomplete(beforeCursor, widthMethod, commands, autocomplete) {
  const head = parseSlashHead(beforeCursor, /\s/);
  if (!head || head.end === beforeCursor.length) return;
  const command = commands.find(
    (command2) => command2.slash?.arguments && (command2.slash.name === head.name || command2.slash.aliases?.includes(head.name) === true)
  );
  if (!command) return;
  const type = autocomplete?.(command);
  if (!type) return;
  return {
    type,
    index: measureEditText2(beforeCursor.slice(0, head.end + 1), { widthMethod })
  };
}
function directoryAutocompleteSearch(query, directory, home) {
  if (query === "~") return { directory: home, prefix: "~/", query: "" };
  if (query.startsWith("~/")) return directorySearch(query.slice(2), home, "~/");
  if (/^(?:\.\.\/)*\.\.$/.test(query))
    return { directory: path__default.resolve(directory, query), prefix: query + "/", query: "" };
  if (query.startsWith("/")) return directorySearch(query.slice(1), path__default.parse(directory).root, "/");
  return directorySearch(query, directory, "");
}
function directorySearch(query, root, prefix) {
  const separator = query.lastIndexOf("/");
  if (separator === -1) return { directory: root, prefix, query };
  const parent = query.slice(0, separator + 1);
  return {
    directory: path__default.resolve(root, parent),
    prefix: prefix + parent,
    query: query.slice(separator + 1)
  };
}
function directoryAutocompleteResultValue(directory, search) {
  return search.prefix + directory.replace(/^[\\/]+/, "");
}
function directoryAutocompleteExactValue(value, search) {
  if (!value || !search.prefix || search.query) return;
  return value;
}
function directoryAutocompleteMatches(directory, query) {
  const value = directory.replace(/^[\\/]+/, "");
  if (!query && value.startsWith(".")) return false;
  return value.toLowerCase().startsWith(query.toLowerCase());
}
function directoryRecentValue(directory, home) {
  const relative = path__default.relative(home, directory);
  if (!relative) return "~";
  if (relative !== ".." && !relative.startsWith(".." + path__default.sep) && !path__default.isAbsolute(relative))
    return "~/" + relative.split(path__default.sep).join("/");
  return directory;
}

export { directoryAutocomplete, directoryAutocompleteExactValue, directoryAutocompleteMatches, directoryAutocompleteResultValue, directoryAutocompleteSearch, directoryRecentValue, slashArgumentAutocomplete };
