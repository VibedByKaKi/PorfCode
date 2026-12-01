import { GenerateHandler } from './handlers/generate.mjs';
import { VoiceHandler } from './handlers/voice.mjs';
import { MessageHandler } from './handlers/message.mjs';
import { ModelHandler } from './handlers/model.mjs';
import { ProviderHandler } from './handlers/provider.mjs';
import { SessionHandler } from './handlers/session.mjs';
import { PermissionHandler } from './handlers/permission.mjs';
import { FileSystemHandler } from './handlers/fs.mjs';
import { FormHandler } from './handlers/form.mjs';
import { CommandHandler } from './handlers/command.mjs';
import { SkillHandler } from './handlers/skill.mjs';
import { RpcHandler } from './handlers/rpc.mjs';
import { EventHandler } from './handlers/event.mjs';
import { AgentHandler } from './handlers/agent.mjs';
import { PluginHandler } from './handlers/plugin.mjs';
import { ServerHandler } from './handlers/server.mjs';
import { DebugHandler } from './handlers/debug.mjs';
import { PtyHandler } from './handlers/pty.mjs';
import { PersistentPtyHandler } from './handlers/persistent-pty.mjs';
import { ShellHandler } from './handlers/shell.mjs';
import { ReferenceHandler } from './handlers/reference.mjs';
import { LocationHandler } from './handlers/location.mjs';
import { IntegrationHandler } from './handlers/integration.mjs';
import { WebSearchHandler } from './handlers/websearch.mjs';
import { UsageHandler } from './handlers/usage.mjs';
import { FlagHandler } from './handlers/flag.mjs';
import { McpHandler } from './handlers/mcp.mjs';
import { CredentialHandler } from './handlers/credential.mjs';
import { ProjectHandler } from './handlers/project.mjs';
import { WorktreeHandler } from './handlers/worktree.mjs';
import { VcsHandler } from './handlers/vcs.mjs';
import { layer } from './event-feed.mjs';
import { extension } from './space-store.mjs';
import { MigrationHandler } from './handlers/migration.mjs';
import { ConfigHandler } from './handlers/config.mjs';
import { mergeAll, provide } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';

const handlers = mergeAll(
  ServerHandler,
  DebugHandler,
  MigrationHandler,
  LocationHandler,
  AgentHandler,
  PluginHandler,
  SessionHandler,
  MessageHandler,
  ModelHandler,
  GenerateHandler,
  VoiceHandler,
  ProviderHandler,
  IntegrationHandler,
  WebSearchHandler,
  UsageHandler,
  FlagHandler,
  McpHandler,
  CredentialHandler,
  ProjectHandler,
  FormHandler,
  PermissionHandler,
  FileSystemHandler,
  CommandHandler,
  SkillHandler,
  RpcHandler,
  EventHandler.pipe(provide(layer(extension))),
  PtyHandler,
  PersistentPtyHandler,
  ShellHandler,
  ReferenceHandler,
  WorktreeHandler,
  VcsHandler,
  ConfigHandler
);

export { handlers };
