import { useConfig } from '../config/index.mjs';
import { useArgs } from './args.mjs';
import { createSimpleContext } from './helper.mjs';

const {
  use: usePermission,
  provider: PermissionProvider
} = createSimpleContext({
  name: "Permission",
  init: () => {
    const args = useArgs();
    const config = useConfig();
    return {
      get mode() {
        return args.auto ? "autoaccept" : config.data.session.permissions;
      }
    };
  }
});

export { PermissionProvider, usePermission };
