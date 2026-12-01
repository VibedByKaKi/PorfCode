const migration = {
  id: "20260501142318_next_venus",
  statements: [`ALTER TABLE \`session\` ADD \`agent\` text;`, `ALTER TABLE \`session\` ADD \`model\` text;`]
};

export { migration as default };
