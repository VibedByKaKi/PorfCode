import { formatPath } from '../util/path-format.mjs';
import { useLocation } from './location.mjs';
import { useTuiPaths } from './runtime.mjs';

function usePathFormatter() {
  const paths = useTuiPaths();
  const location = useLocation();
  return {
    path: () => location.current?.directory || paths.cwd,
    format: (input) => formatPath(input, {
      base: location.current?.directory || paths.cwd,
      home: paths.home
    })
  };
}

export { usePathFormatter };
