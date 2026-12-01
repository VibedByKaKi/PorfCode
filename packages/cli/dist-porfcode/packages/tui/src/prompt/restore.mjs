import { useRenderer } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useClient } from '../context/client.mjs';
import { useToast } from '../ui/toast.mjs';
import { isMissingMedia } from '../util/media.mjs';
import { restoredPromptInput } from './codec.mjs';
import { promptMentionsToCells } from './mention.mjs';

function usePromptRestore() {
  const client = useClient();
  const toast = useToast();
  const renderer = useRenderer();
  return async (input, options) => {
    let missing = 0;
    const prompt = await restoredPromptInput(
      input,
      (uri) => client.media.read(uri).catch((error) => {
        if (options?.allowMissing === false || !isMissingMedia(error)) throw error;
        missing++;
        return void 0;
      })
    );
    if (missing)
      toast.show({
        message: missing === 1 ? "An image in this message is no longer stored, so it can't be restored" : `${missing} images in this message are no longer stored, so they can't be restored`,
        variant: "warning"
      });
    return { ...promptMentionsToCells(prompt, renderer.widthMethod), pasted: [] };
  };
}

export { usePromptRestore };
