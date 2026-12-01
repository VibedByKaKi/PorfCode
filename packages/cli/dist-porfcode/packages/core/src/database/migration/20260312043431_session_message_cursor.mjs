const migration = {
  id: "20260312043431_session_message_cursor",
  statements: [
    `DROP INDEX IF EXISTS \`message_session_idx\`;`,
    `DROP INDEX IF EXISTS \`part_message_idx\`;`,
    `CREATE INDEX \`message_session_time_created_id_idx\` ON \`message\` (\`session_id\`,\`time_created\`,\`id\`);`,
    `CREATE INDEX \`part_message_id_id_idx\` ON \`part\` (\`message_id\`,\`id\`);`
  ]
};

export { migration as default };
