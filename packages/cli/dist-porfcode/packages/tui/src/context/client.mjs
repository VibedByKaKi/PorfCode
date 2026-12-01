import '../../../schema/src/worktree.mjs';
import '../../../schema/src/session-id.mjs';
import '../../../schema/src/session-message.mjs';
import { onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createClientConnection } from '../../../client/src/solid/connection.mjs';
import { createPersistentPtyClient } from '../../../client/src/solid/pty.mjs';
import { createSimpleContext } from './helper.mjs';
import { createMediaCache } from '../util/media.mjs';
import { useLog } from './log.mjs';
import { createGlobalEmitter } from '../../../../node_modules/.bun/@solid-primitives_event-bus@1.1.2_5acd844aa9e09af0/node_modules/@solid-primitives/event-bus/dist/emitter.mjs';

const {
  use: useClient,
  provider: ClientProvider,
  context: ClientContext
} = createSimpleContext({
  name: "Client",
  init: (props) => {
    const log = useLog({
      component: "client"
    });
    const service = props.service;
    const events = createGlobalEmitter();
    let api = props.api;
    let url = props.url;
    let headers = props.headers;
    let persistentPty = url ? createPersistentPtyClient(api, {
      url
    }) : void 0;
    const media = createMediaCache(() => api);
    const connection = createClientConnection(api, {
      reconnect: service ? async (signal) => {
        const next = await service.reconnect(signal);
        api = next.api;
        if (next.url) url = next.url;
        headers = next.headers;
        if (url) persistentPty = createPersistentPtyClient(api, {
          url
        });
        return api;
      } : void 0,
      onEvent(event) {
        events.emit(event.type, event);
      },
      log
    });
    onCleanup(() => {
      events.clear();
    });
    return {
      get api() {
        return api;
      },
      get url() {
        return url;
      },
      get headers() {
        return headers;
      },
      get persistentPty() {
        if (!persistentPty) throw new Error("Persistent terminal server endpoint is unavailable");
        return persistentPty;
      },
      event: {
        on: events.on,
        listen: events.listen
      },
      connection,
      media,
      restart: service?.restart
    };
  }
});

export { ClientContext, ClientProvider, useClient };
