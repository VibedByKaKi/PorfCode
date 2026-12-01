import * as plugin from '../../../plugin/src/effect/plugin.mjs';
import * as agent from '../../../schema/src/agent.mjs';
import '../../../schema/src/artifact.mjs';
import * as command from '../../../schema/src/command.mjs';
import * as connection from '../../../schema/src/connection.mjs';
import * as credential from '../../../schema/src/credential.mjs';
import * as integration from '../../../schema/src/integration.mjs';
import '../../../schema/src/location.mjs';
import '../../../schema/src/mcp.mjs';
import * as model from '../../../schema/src/model.mjs';
import '../../../schema/src/persistent-pty.mjs';
import * as provider from '../../../schema/src/provider.mjs';
import * as reference from '../../../schema/src/reference.mjs';
import * as skill from '../../../schema/src/skill.mjs';
import { Error } from '../../../schema/src/tool.mjs';
import '../../../schema/src/vcs.mjs';
import '../../../schema/src/websearch.mjs';
import '../../../schema/src/worktree.mjs';

const key = Symbol.for("opencode.plugin.v2.effect");
globalThis[key] = {
  Agent: agent,
  Command: command,
  Connection: connection,
  Credential: credential,
  Integration: integration,
  Model: model,
  Plugin: plugin,
  Provider: provider,
  Reference: reference,
  Skill: skill,
  Tool: { Error: Error }
};
