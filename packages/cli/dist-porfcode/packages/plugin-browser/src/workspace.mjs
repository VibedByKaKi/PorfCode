import { realpath } from 'node:fs/promises';
import { relative, sep, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

async function workspaceTarget(file, roots) {
  const candidates = roots.filter((root) => {
    const child = relative(root, file);
    return child !== ".." && !child.startsWith(`..${sep}`) && !isAbsolute(child);
  });
  if (!candidates.length) return;
  const [target, directories] = await Promise.all([realpath(file), Promise.all(candidates.map((root) => realpath(root)))]);
  const href = pathToFileURL(target).href;
  return directories.some((root) => {
    const base = pathToFileURL(root).href;
    return href === base || href.startsWith(`${base.replace(/\/$/, "")}/`);
  }) ? target : void 0;
}

export { workspaceTarget };
