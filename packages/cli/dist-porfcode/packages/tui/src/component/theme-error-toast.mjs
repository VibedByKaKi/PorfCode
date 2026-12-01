import { onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useThemes } from '../context/theme.mjs';
import { useToast } from '../ui/toast.mjs';

function ThemeErrorToast() {
  const themes = useThemes();
  const toast = useToast();
  onCleanup(themes.onError(({
    name,
    error
  }) => toast.show({
    variant: "error",
    title: `Failed to load theme: ${name}`,
    message: error.message
  })));
  return null;
}

export { ThemeErrorToast };
