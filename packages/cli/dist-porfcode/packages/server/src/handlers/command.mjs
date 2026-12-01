import { Service } from '../../../core/src/command.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';

const CommandHandler = group(
  Api,
  "server.command",
  (handlers) => handlers.handle("command.list", () => response(Service.use((command) => command.list())))
);

export { CommandHandler };
