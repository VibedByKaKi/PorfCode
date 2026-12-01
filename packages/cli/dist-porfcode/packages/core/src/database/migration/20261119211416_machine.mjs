const migration = {
  id: "20261119211416_machine",
  statements: [
    `
        CREATE TABLE \`machine\` (
          \`id\` text PRIMARY KEY,
          \`time_created\` integer NOT NULL
        );
      `
  ]
};

export { migration as default };
