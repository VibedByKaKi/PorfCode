import { SchemaErrorMiddleware } from './middleware/schema-error.mjs';
import { GenerateGroup } from './groups/generate.mjs';
import { ExperimentalGroup } from './groups/experimental.mjs';
import { VoiceGroup } from './groups/voice.mjs';
import { MessageGroup } from './groups/message.mjs';
import { ModelGroup } from './groups/model.mjs';
import { ProviderGroup } from './groups/provider.mjs';
import { makeSessionGroup } from './groups/session.mjs';
import { makePermissionGroup } from './groups/permission.mjs';
import { FileSystemGroup } from './groups/fs.mjs';
import { makeFormGroup } from './groups/form.mjs';
import { CommandGroup } from './groups/command.mjs';
import { SkillGroup } from './groups/skill.mjs';
import { RpcGroup } from './groups/rpc.mjs';
import { EventGroup } from './groups/event.mjs';
import { AgentGroup } from './groups/agent.mjs';
import { PluginGroup } from './groups/plugin.mjs';
import { ServerGroup } from './groups/server.mjs';
import { DebugGroup } from './groups/debug.mjs';
import { makePtyGroup } from './groups/pty.mjs';
import { ShellGroup } from './groups/shell.mjs';
import { ReferenceGroup } from './groups/reference.mjs';
import { Authorization } from './middleware/authorization.mjs';
import { makeLocationGroup } from './groups/location.mjs';
import { IntegrationGroup } from './groups/integration.mjs';
import { WebSearchGroup } from './groups/websearch.mjs';
import { UsageGroup } from './groups/usage.mjs';
import { FlagGroup } from './groups/flag.mjs';
import { makeMcpGroup } from './groups/mcp.mjs';
import { CredentialGroup } from './groups/credential.mjs';
import { ProjectGroup } from './groups/project.mjs';
import { WorktreeGroup } from './groups/worktree.mjs';
import { VcsGroup } from './groups/vcs.mjs';
import { MigrationGroup } from './groups/migration.mjs';
import { ConfigGroup } from './groups/config.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApi.mjs';
import { annotations } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const makeApiFromGroup = (eventGroup, locationMiddleware, formLocationMiddleware, sessionLocationMiddleware) => make("server").add(ServerGroup).add(makeLocationGroup(locationMiddleware)).add(AgentGroup.middleware(locationMiddleware)).add(PluginGroup.middleware(locationMiddleware)).add(makeSessionGroup(sessionLocationMiddleware, formLocationMiddleware)).add(MessageGroup).add(ModelGroup.middleware(locationMiddleware)).add(GenerateGroup).add(VoiceGroup).add(ProviderGroup.middleware(locationMiddleware)).add(IntegrationGroup.middleware(locationMiddleware)).add(makeMcpGroup(locationMiddleware)).add(CredentialGroup).add(ProjectGroup).add(makeFormGroup(locationMiddleware)).add(makePermissionGroup(locationMiddleware, sessionLocationMiddleware)).add(FileSystemGroup.middleware(locationMiddleware)).add(CommandGroup.middleware(locationMiddleware)).add(SkillGroup.middleware(locationMiddleware)).add(RpcGroup.middleware(locationMiddleware)).add(eventGroup).add(makePtyGroup(locationMiddleware)).add(ExperimentalGroup).add(ShellGroup.middleware(locationMiddleware)).add(ReferenceGroup.middleware(locationMiddleware)).add(WorktreeGroup).add(VcsGroup.middleware(locationMiddleware)).add(DebugGroup).add(MigrationGroup).add(WebSearchGroup.middleware(locationMiddleware)).add(UsageGroup.middleware(locationMiddleware)).add(FlagGroup.middleware(locationMiddleware)).add(ConfigGroup.middleware(locationMiddleware)).annotateMerge(
  annotations({
    title: "opencode HttpApi",
    version: "0.0.1",
    description: "Experimental HttpApi surface for selected instance routes."
  })
).middleware(Authorization).middleware(SchemaErrorMiddleware);
const makeDefaultApi = (options) => makeApiFromGroup(
  EventGroup,
  options.locationMiddleware,
  options.formLocationMiddleware,
  options.sessionLocationMiddleware
);

export { makeDefaultApi };
