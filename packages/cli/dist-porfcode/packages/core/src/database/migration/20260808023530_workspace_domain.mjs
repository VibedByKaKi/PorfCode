const migration = {
  id: "20260808023530_workspace_domain",
  statements: [
    `DROP TABLE \`workspace\`;`,
    `
        CREATE TABLE \`workspace\` (
          \`id\` text PRIMARY KEY,
          \`provider\` text NOT NULL,
          \`binding\` text NOT NULL,
          \`created_at\` integer NOT NULL,
          \`last_used_at\` integer NOT NULL
        );
      `
  ]
};

export { migration as default };
