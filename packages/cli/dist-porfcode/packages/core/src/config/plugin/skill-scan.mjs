import * as SkillScan from "./skill-scan.mjs";
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import path__default from 'path';
import { fn, orElseSucceed, forEach, succeed, map } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const MAX_DEPTH = 6;
const ignore = [...FSUtil.ignoreGlobs, "**/.*", "**/.*/**"];
const scan = fn("SkillScan.scan")(function* (root) {
  const fs = yield* FSUtil.Service;
  const files = [];
  const queue = [{ directory: root, depth: 0 }];
  for (const item of queue) {
    const entries = yield* fs.readDirectoryEntries(item.directory).pipe(orElseSucceed(() => []));
    const children = yield* forEach(
      entries.filter((entry) => !entry.name.startsWith(".") && !FSUtil.ignoredDirectories.includes(entry.name)),
      (entry) => {
        const target = path__default.join(item.directory, entry.name);
        if (entry.type !== "SymbolicLink") return succeed({ name: entry.name, path: target, type: entry.type });
        return fs.stat(target).pipe(
          map((info) => info.type),
          orElseSucceed(() => "Unknown"),
          map((type) => ({ name: entry.name, path: target, type }))
        );
      }
    );
    const skill = children.find((child) => child.type === "File" && child.name === "SKILL.md");
    if (skill) {
      files.push(skill.path);
      continue;
    }
    if (item.depth === 0)
      files.push(
        ...children.filter((child) => child.type === "File" && child.name.endsWith(".md")).map((child) => child.path)
      );
    if (item.depth < MAX_DEPTH)
      queue.push(
        ...children.filter((child) => child.type === "Directory").map((child) => ({ directory: child.path, depth: item.depth + 1 }))
      );
  }
  return files.toSorted();
});

export { ignore, scan };
