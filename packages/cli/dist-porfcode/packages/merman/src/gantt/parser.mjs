import { firstMeaningfulMermaidLine, meaningfulNumberedMermaidLines, stripMermaidQuotes } from '../core/mermaid.mjs';
import { MermaidSyntaxError } from '../diagnostics.mjs';

const HEADER_RE = /^gantt$/i;
const DIRECTIVE_RE = /^(title|dateFormat|axisFormat|tickInterval|excludes|todayMarker)\s+(.+)$/i;
const SECTION_RE = /^section(?:\s+(.+))?$/i;
const ACCESSIBILITY_RE = /^acc(?:Title|Descr)(?::|\s|$)/i;
const TASK_STATES = /* @__PURE__ */ new Set(["active", "done", "crit", "milestone", "vert"]);
function isMermaidGanttDiagram(content) {
  return HEADER_RE.test(firstMeaningfulMermaidLine(content) ?? "");
}
function parseMermaidGanttDiagram(content) {
  const tasks = [];
  const entries = [];
  const tasksById = /* @__PURE__ */ new Map();
  let title;
  let dateFormat = "YYYY-MM-DD";
  let axisFormat = "%Y-%m-%d";
  let section;
  let headerSeen = false;
  let inAccessibilityDescription = false;
  for (const source of meaningfulNumberedMermaidLines(content)) {
    const line = stripComment(source.text);
    if (inAccessibilityDescription) {
      if (line === "}") inAccessibilityDescription = false;
      continue;
    }
    if (/^accDescr\s*\{$/i.test(line)) {
      inAccessibilityDescription = true;
      continue;
    }
    if (ACCESSIBILITY_RE.test(line)) continue;
    if (!line) continue;
    if (HEADER_RE.test(line)) {
      if (headerSeen) throw syntaxError(source.lineNumber, line, "Gantt header can only appear once");
      headerSeen = true;
      continue;
    }
    if (!headerSeen) throw syntaxError(source.lineNumber, line, "Gantt header is required");
    const sectionMatch = line.match(SECTION_RE);
    if (sectionMatch) {
      if (!sectionMatch[1]) throw syntaxError(source.lineNumber, line, "Gantt section cannot be empty");
      section = { label: stripMermaidQuotes(sectionMatch[1]) };
      entries.push({ type: "section", section });
      continue;
    }
    const directive = line.match(DIRECTIVE_RE);
    if (directive) {
      const name = directive[1].toLowerCase();
      const value = directive[2].trim();
      if (name === "title") title = stripMermaidQuotes(value);
      if (name === "dateformat") dateFormat = value;
      if (name === "axisformat") axisFormat = value;
      if (!["title", "dateformat", "axisformat"].includes(name)) {
        throw syntaxError(source.lineNumber, line, `${directive[1]} is not supported`);
      }
      continue;
    }
    const separator = line.indexOf(":");
    if (separator < 1) throw syntaxError(source.lineNumber, line);
    const label = stripMermaidQuotes(line.slice(0, separator));
    const fields = line.slice(separator + 1).split(",").map((field) => field.trim()).filter(Boolean);
    const flags = /* @__PURE__ */ new Set();
    while (fields[0] && TASK_STATES.has(fields[0].toLowerCase())) flags.add(fields.shift().toLowerCase());
    if (fields.length < 2 || fields.length > 3) {
      throw syntaxError(source.lineNumber, line, "Gantt tasks require a start and end or duration");
    }
    const id = fields.length === 3 ? fields.shift() : void 0;
    if (id && tasksById.has(id)) throw syntaxError(source.lineNumber, line, `Duplicate task id "${id}"`);
    const start = parseStart(fields[0], dateFormat, tasksById, source.lineNumber, line);
    const end = parseEnd(fields[1], start, dateFormat, source.lineNumber, line);
    if (end < start) throw syntaxError(source.lineNumber, line, "Gantt task cannot end before it starts");
    const task = {
      label,
      ...id ? { id } : {},
      ...section ? { section } : {},
      start,
      end,
      state: taskState(flags)
    };
    tasks.push(task);
    entries.push({ type: "task", task });
    if (id) tasksById.set(id, task);
  }
  if (!headerSeen) throw new MermaidSyntaxError("gantt", 1, "", "Gantt header is required");
  return { ...title === void 0 ? {} : { title }, dateFormat, axisFormat, tasks, entries };
}
function parseStart(value, format, tasksById, lineNumber, sourceLine) {
  if (!/^after\s+/i.test(value)) return parseDate(value, format, lineNumber, sourceLine);
  const dependencies = value.replace(/^after\s+/i, "").trim().split(/\s+/);
  const tasks = dependencies.map((id) => tasksById.get(id));
  const missing = dependencies.find((_, index) => !tasks[index]);
  if (missing) throw syntaxError(lineNumber, sourceLine, `Unknown Gantt task id "${missing}"`);
  return Math.max(...tasks.map((task) => task.end));
}
function parseEnd(value, start, format, lineNumber, sourceLine) {
  const duration = value.match(/^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)$/i);
  if (!duration) return parseDate(value, format, lineNumber, sourceLine);
  const units = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 };
  return start + Number(duration[1]) * units[duration[2].toLowerCase()];
}
function parseDate(value, format, lineNumber, sourceLine) {
  const numeric = Number(value);
  if (format === "s" && Number.isFinite(numeric)) return numeric * 1e3;
  if (format === "X" && Number.isFinite(numeric)) return numeric * 1e3;
  if (format === "x" && Number.isFinite(numeric)) return numeric;
  const calendar = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (calendar && ["YYYY-MM-DD", "YYYY-MM-DD HH:mm", "YYYY-MM-DD HH:mm:ss"].includes(format)) {
    return Date.UTC(
      Number(calendar[1]),
      Number(calendar[2]) - 1,
      Number(calendar[3]),
      Number(calendar[4] ?? 0),
      Number(calendar[5] ?? 0),
      Number(calendar[6] ?? 0)
    );
  }
  throw syntaxError(lineNumber, sourceLine, `Unsupported date "${value}" for dateFormat ${format}`);
}
function taskState(flags) {
  if (flags.has("milestone")) return "milestone";
  if (flags.has("crit")) return "critical";
  if (flags.has("done")) return "done";
  if (flags.has("active")) return "active";
  return "task";
}
function stripComment(value) {
  const comment = value.indexOf("%%");
  return (comment < 0 ? value : value.slice(0, comment)).trim();
}
function syntaxError(lineNumber, sourceLine, reason) {
  return new MermaidSyntaxError("gantt", lineNumber, sourceLine, reason);
}

export { isMermaidGanttDiagram, parseMermaidGanttDiagram };
