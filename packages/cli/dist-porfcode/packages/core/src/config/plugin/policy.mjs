import * as ConfigPolicyPlugin from "./policy.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Service as Service$3 } from '../../bus.mjs';
import { Service } from '../../config.mjs';
import { Service as Service$1, Event } from '../../credential.mjs';
import { accounts, decision, statements, integrationResource } from '../../managed-policy.mjs';
import '../../permission.mjs';
import { batch } from '../../state.mjs';
import { match } from '../../util/wildcard.mjs';
import { Service as Service$2 } from '../../websearch.mjs';
import { suppliers } from '../integration.mjs';
import { observe } from './entry-observer.mjs';
import { fn, all, gen, forkScoped, runSyncWith, context, logDebug, sync } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { ignoresCase } from '../../permission/policy.mjs';

const Plugin = define({
  id: "opencode.config.policy",
  effect: fn(function* (ctx) {
    const config = yield* Service;
    const credentials = yield* Service$1;
    const websearch = yield* Service$2;
    const bus = yield* Service$3;
    const reload = batch(
      all([ctx.provider.reload(), ctx.mcp.reload(), ctx.skill.reload(), websearch.reload()], {
        discard: true
      })
    );
    const loaded = yield* observe(config, ctx.event, reload);
    const policies = () => statements(loaded.entries);
    const current = { accounts: accounts(yield* credentials.all()) };
    yield* bus.subscribe([Event.Updated, Event.Switched]).pipe(
      runForEach(
        () => gen(function* () {
          const next = accounts(yield* credentials.all());
          if (next.size === current.accounts.size && Array.from(next).every(([id, account]) => current.accounts.get(id) === account))
            return;
          current.accounts = next;
          yield* batch(all([ctx.provider.reload(), websearch.reload()], { discard: true }));
        })
      ),
      forkScoped({ startImmediately: true })
    );
    const integrationDenied = (statements, integrationID) => decision(
      statements,
      "integration.use",
      integrationResource(integrationID, current.accounts.get(integrationID))
    ) === "deny";
    const runSync = runSyncWith(yield* context());
    yield* ctx.provider.transform((providers) => {
      const statements = policies();
      const suppliers$1 = suppliers(loaded.entries);
      const denied = [];
      for (const record of providers.list()) {
        const provider = decision(statements, "provider.use", record.provider.id) === "deny" || integrationDenied(
          statements,
          suppliers$1.get(record.provider.id) ?? record.provider.integrationID ?? record.provider.id
        );
        if (!provider) continue;
        providers.remove(record.provider.id);
        if (record.provider.activation === "enabled") denied.push(record.provider.id);
      }
      if (denied.length) runSync(logDebug("providers denied by policy", { providers: denied }));
    });
    yield* websearch.transform((editor) => {
      const statements = policies();
      for (const provider of editor.list()) {
        if (decision(statements, "websearch.use", provider.id) === "deny" || integrationDenied(statements, provider.id))
          editor.remove(provider.id);
      }
    });
    yield* ctx.mcp.transform((servers) => {
      const statements = policies();
      for (const [name] of servers.list()) {
        if (decision(statements, "mcp.use", name) === "deny") servers.remove(name);
      }
    });
    yield* ctx.skill.transform((skills) => {
      const statements = policies();
      for (const skill of skills.list()) {
        if (decision(statements, "skill.use", skill.id) === "deny") skills.remove(skill.id);
      }
    });
    yield* ctx.permission.hook(
      "evaluate",
      (event) => sync(() => {
        const statements = policies();
        const denied = event.resources.map(
          (resource) => statements.findLast(
            (policy) => policy.action === "tool.use" && match(
              `${event.action}:${resource}`,
              policy.resource,
              ignoresCase(event.action, resource)
            )
          )
        ).find((policy) => policy?.effect === "deny");
        if (!denied) return;
        event.effect = "deny";
        event.message = denied.message;
      })
    );
  })
});

export { Plugin };
