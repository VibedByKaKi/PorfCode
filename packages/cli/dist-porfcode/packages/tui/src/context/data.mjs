import { createData } from '../../../client/src/solid/data.mjs';
export { locationKey } from '../../../client/src/solid/data.mjs';
import { createEffect, on } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import '../../../client/src/solid/pty.mjs';
import { withMediaRefs } from '../../../client/src/promise/media.mjs';
import { createSimpleContext } from './helper.mjs';
import { useClient } from './client.mjs';
import { useConfig } from '../config/index.mjs';

const {
  use: useData,
  provider: DataProvider
} = createSimpleContext({
  name: "Data",
  init: (props) => {
    const client = useClient();
    const config = useConfig();
    const data = createData({
      // Only the transcript store reads stored media as `media:<hash>` refs; plugins and other callers keep inline bytes.
      api: () => withMediaRefs(client.api),
      event: client.event,
      connection: client.connection,
      directory: props.directory,
      // Live tool events carry screenshots as inline base64, which open tabs would otherwise hold for the whole run.
      // Read per event, so toggling previews applies to new results without a restart.
      omitToolFileData: () => !config.data.session?.image_preview
    });
    createEffect(on(() => config.data.session?.image_preview === true, (preview) => {
      if (preview) void data.session.message.restoreFiles();
    }, {
      defer: true
    }));
    const [generatingTitles, setGeneratingTitles] = createStore({});
    return {
      ...data,
      location: {
        ...data.location,
        async sync(ref) {
          await data.location.syncInfo(ref);
          await Promise.all([data.location.sync(ref), data.location.config.sync(ref)]);
        }
      },
      session: {
        ...data.session,
        title: {
          pending: (sessionID) => generatingTitles[sessionID] === true,
          async generate(sessionID) {
            if (generatingTitles[sessionID]) return;
            setGeneratingTitles(sessionID, true);
            await client.api.session.update({
              sessionID,
              title: ""
            }).then(() => {
              data.session.invalidate(sessionID);
              return data.session.sync(sessionID);
            }).finally(() => setGeneratingTitles(sessionID, void 0));
          }
        }
      }
    };
  }
});

export { DataProvider, useData };
