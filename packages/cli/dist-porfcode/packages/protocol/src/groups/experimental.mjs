import { ArtifactEndpoints } from './artifact.mjs';
import { BlobEndpoints } from './blob.mjs';
import { BrowserTunnelEndpoint } from './experimental/browser-tunnel.mjs';
import { AutomationEndpoints } from './automation.mjs';
import { JobEndpoints } from './job.mjs';
import { MachineEndpoints } from './machine.mjs';
import { SpaceEndpoints } from './space.mjs';
import { MediaGetEndpoint } from './media.mjs';
import { PersistentPtyGroup } from './persistent-pty.mjs';
import { PushEndpoints } from './push.mjs';

const ExperimentalGroup = PersistentPtyGroup.add(
  MediaGetEndpoint,
  ...BlobEndpoints,
  BrowserTunnelEndpoint,
  ...AutomationEndpoints,
  ...ArtifactEndpoints,
  ...JobEndpoints,
  ...MachineEndpoints,
  ...PushEndpoints,
  ...SpaceEndpoints
);

export { ExperimentalGroup };
