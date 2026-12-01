import * as Spec from "./spec.mjs";
import { make as make$1, withDescription, withGlobalFlags, unlisted, withAlias } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/cli/Command.mjs';

function make(name, options = {}) {
  const aliases = options.aliases ?? [];
  const params = options.params ?? {};
  const command = make$1(name, params);
  const described = options.description ? command.pipe(withDescription(options.description)) : command;
  const flagged = options.globalFlags?.length ? described.pipe(withGlobalFlags(options.globalFlags)) : described;
  const listed = options.hidden ? flagged.pipe(unlisted) : flagged;
  const spec = aliases.length > 0 ? listed.pipe(withAlias(aliases[0])) : listed;
  const commands = Object.fromEntries(
    (options.commands ?? []).map((command2) => [command2.name, command2])
  );
  const extra = aliases.slice(1).map((alias) => {
    const aliasCommand = make$1(alias, params);
    const aliasDescribed = options.description ? aliasCommand.pipe(withDescription(options.description)) : aliasCommand;
    const aliasSpec = options.globalFlags?.length ? aliasDescribed.pipe(withGlobalFlags(options.globalFlags)) : aliasDescribed;
    return { name: alias, spec: options.hidden ? aliasSpec.pipe(unlisted) : aliasSpec, commands, aliases: [] };
  });
  return {
    name,
    spec,
    commands,
    aliases: extra
  };
}

export { make };
