import { SeedanceVideo } from '../protocols/seedance-video.mjs';
import { bearer } from '../route/auth-options.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { toConfig } from './settings.mjs';

const id = ProviderID.make("byteplus");
const auth = (options) => bearer(options, "BYTEPLUS_API_KEY");
const configure = (input = {}) => {
  const media = deployment(input, auth(input));
  return {
    id,
    video: (modelID, providerOptions) => SeedanceVideo.byteplus.model({ ...media, id: modelID, providerOptions }),
    configure
  };
};
configure();
const videoModel = (modelID, settings) => {
  const input = toConfig(settings);
  return configure(input).video(modelID, input.providerOptions);
};

export { configure, id, videoModel };
