import { gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const migration = {
  id: "20260511173437_session-metadata",
  up(tx) {
    return gen(function* () {
      if ((yield* tx.all(`PRAGMA table_info(\`session\`)`)).some((column) => column.name === "metadata"))
        return;
      yield* tx.run(`ALTER TABLE \`session\` ADD \`metadata\` text;`);
    });
  }
};

export { migration as default };
