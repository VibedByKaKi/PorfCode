const migration = {
  id: "20261120004954_machine-key",
  statements: [
    `ALTER TABLE \`machine\` ADD \`key\` text;`,
    `CREATE UNIQUE INDEX \`machine_key_idx\` ON \`machine\` (\`key\`);`
  ]
};

export { migration as default };
