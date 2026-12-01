const migration = {
  id: "20260511000411_data_migration_state",
  statements: [
    `
        CREATE TABLE \`data_migration\` (
          \`name\` text PRIMARY KEY,
          \`time_completed\` integer NOT NULL
        );
      `
  ]
};

export { migration as default };
