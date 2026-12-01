const migration = {
  id: "20261029073502_session_time_busy",
  statements: [`ALTER TABLE \`session_v2\` ADD \`time_busy\` integer;`]
};

export { migration as default };
