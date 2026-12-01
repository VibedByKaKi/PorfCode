import { useClient } from './client.mjs';

function useEvent() {
  const client = useClient();
  function subscribe(handler) {
    return client.event.listen(({ details }) => {
      if (details.type === "server.connected") return;
      handler(details, { directory: details.location?.directory });
    });
  }
  function on(type, handler) {
    return client.event.on(type, (event) => {
      handler(event, { directory: event.location?.directory });
    });
  }
  return {
    subscribe,
    on
  };
}

export { useEvent };
