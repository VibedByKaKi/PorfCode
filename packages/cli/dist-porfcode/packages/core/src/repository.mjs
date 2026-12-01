import * as Repository from "./repository.mjs";
import path__default from 'path';
import { fileURLToPath } from 'url';
import { TaggedError, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class InvalidReferenceError extends TaggedError()(
  "RepositoryInvalidReferenceError",
  {
    repository: String,
    message: String
  }
) {
}
class UnsupportedLocalRepositoryError extends TaggedError()(
  "RepositoryUnsupportedLocalRepositoryError",
  {
    repository: String,
    message: String
  }
) {
}
class InvalidBranchError extends TaggedError()("RepositoryInvalidBranchError", {
  branch: String,
  message: String
}) {
}
function parse(input) {
  const cleaned = normalizeInput(input);
  if (!cleaned) return;
  const githubPrefixed = cleaned.match(/^github:([^/\s]+)\/([^/\s]+)$/);
  if (githubPrefixed) return buildRemote({ host: "github.com", segments: [githubPrefixed[1], githubPrefixed[2]] });
  if (!cleaned.includes("://")) {
    const scp = cleaned.match(/^(?:[^@/\s]+@)?([^:/\s]+):(.+)$/);
    if (scp) return buildRemote({ host: scp[1], segments: parts(scp[2]), remote: cleaned });
    const direct = parts(cleaned);
    if (direct.length >= 2 && hostLike(direct[0])) return buildRemote({ host: direct[0], segments: direct.slice(1) });
    if (direct.length === 2) return buildRemote({ host: "github.com", segments: direct });
  }
  try {
    const url = new URL(cleaned);
    if (url.protocol === "file:") return buildFile({ url, remote: cleaned });
    const segments = parts(url.pathname);
    return buildRemote({
      host: url.host,
      segments,
      remote: url.host === "github.com" ? githubRemote(segments.join("/")) : cleaned,
      protocol: url.protocol
    });
  } catch {
    return;
  }
}
function parseRemote(input) {
  const reference = parse(input);
  if (!reference) {
    throw new InvalidReferenceError({
      repository: input,
      message: "Repository must be a git URL, host/path reference, or GitHub owner/repo shorthand"
    });
  }
  if (!isRemote(reference)) {
    throw new UnsupportedLocalRepositoryError({
      repository: input,
      message: "Local file repositories are not supported"
    });
  }
  return reference;
}
function validateBranch(branch) {
  if (/^[A-Za-z0-9/_.-]+$/.test(branch) && !branch.startsWith("-") && !branch.includes("..")) return;
  throw new InvalidBranchError({
    branch,
    message: "Branch must contain only alphanumeric characters, /, _, ., and -, and cannot start with - or contain .."
  });
}
function isFile(reference) {
  return reference.protocol === "file:";
}
function isRemote(reference) {
  return !isFile(reference);
}
function cachePath(root, reference, branch) {
  const base = path__default.join(root, ...reference.host.split(":"), ...reference.segments);
  return branch ? `${base}@${encodeURIComponent(branch)}` : base;
}
function cacheIdentity(reference) {
  return `${reference.host}/${reference.path}`;
}
function same(left, right) {
  return cacheIdentity(left) === cacheIdentity(right);
}
function normalizeInput(input) {
  return input.trim().replace(/^git\+/, "").replace(/#.*$/, "").replace(/\/+$/, "");
}
function trimGitSuffix(input) {
  return input.replace(/\.git$/, "");
}
function parts(input) {
  return input.split("/").map((item) => trimGitSuffix(item.trim())).filter(Boolean);
}
function safeHost(input) {
  return Boolean(input) && !input.startsWith("-") && input.split(":").every(safeSegment);
}
function safeSegment(input) {
  return input !== "." && input !== ".." && !input.includes(":") && !/[\s/\\]/.test(input);
}
function hostLike(input) {
  return input.includes(".") || input.includes(":") || input === "localhost";
}
function withSlash(input) {
  return input.endsWith("/") ? input : `${input}/`;
}
function githubRemote(pathname) {
  const base = process.env.OPENCODE_REPO_CLONE_GITHUB_BASE_URL;
  if (!base) return `https://github.com/${pathname}.git`;
  return new URL(`${pathname}.git`, withSlash(base)).href;
}
function buildRemote(input) {
  const segments = input.segments.map(trimGitSuffix).filter(Boolean);
  if (!safeHost(input.host) || !segments.length || segments.some((segment) => !safeSegment(segment))) return;
  const repositoryPath = segments.join("/");
  const host = input.host.toLowerCase();
  return {
    host,
    path: repositoryPath,
    segments,
    repo: segments[segments.length - 1],
    remote: input.remote ?? (host === "github.com" ? githubRemote(repositoryPath) : `https://${host}/${repositoryPath}.git`),
    label: host === "github.com" && segments.length === 2 ? repositoryPath : `${host}/${repositoryPath}`,
    protocol: input.protocol
  };
}
function buildFile(input) {
  const filePath = path__default.normalize(fileURLToPath(input.url));
  const segments = filePath.split(/[\\/]+/).filter(Boolean);
  if (!segments.length) return;
  return {
    host: "file",
    path: filePath,
    segments: segments.map((segment) => segment.replace(/:$/, "")),
    repo: trimGitSuffix(segments[segments.length - 1]),
    remote: input.remote,
    label: filePath,
    protocol: "file:"
  };
}

export { InvalidBranchError, InvalidReferenceError, UnsupportedLocalRepositoryError, cacheIdentity, cachePath, isFile, isRemote, parse, parseRemote, same, validateBranch };
