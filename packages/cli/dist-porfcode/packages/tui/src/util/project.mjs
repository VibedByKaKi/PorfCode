import path__default from 'path';

function projectName(project, fallback = "") {
  const canonical = project?.canonical ?? fallback;
  if (canonical === "/") return fallback ? path__default.basename(fallback) : void 0;
  return project?.name || path__default.basename(canonical);
}

export { projectName };
