import { createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useData } from '../context/data.mjs';
import { useLocation } from '../context/location.mjs';
import { hasConnectedProvider } from '../util/connected-provider.mjs';

function useConnected() {
  const data = useData();
  const location = useLocation();
  return createMemo(() => hasConnectedProvider({
    integrations: data.location.integration.list(location.ref) ?? [],
    providers: data.location.provider.list(location.ref) ?? [],
    models: data.location.model.list(location.ref) ?? []
  }));
}

export { useConnected };
