import { mediaHashFromUri } from '../../../client/src/promise/media.mjs';
import { useContext, createSignal, createEffect, on, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { ClientContext } from '../context/client.mjs';

function createMediaSource(uri) {
  const media = useContext(ClientContext)?.media;
  const [bytes, setBytes] = createSignal(media?.peek(uri()));
  const [failed, setFailed] = createSignal(false);
  createEffect(
    on(uri, (current) => {
      setFailed(false);
      const cached = media?.peek(current);
      setBytes(cached);
      if (cached || !mediaHashFromUri(current)) return;
      if (!media) return setFailed(true);
      let active = true;
      onCleanup(() => {
        active = false;
      });
      media.read(current).then(
        (result) => {
          if (active) setBytes(result);
        },
        () => {
          if (active) setFailed(true);
        }
      );
    })
  );
  return {
    source: () => mediaHashFromUri(uri()) ? bytes() : uri(),
    failed,
    onError: () => setFailed(true)
  };
}

export { createMediaSource };
