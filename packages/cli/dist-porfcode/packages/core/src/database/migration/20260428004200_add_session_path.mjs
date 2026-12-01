const migration = {
  id: "20260428004200_add_session_path",
  statements: [`ALTER TABLE \`session\` ADD \`path\` text;`]
};

export { migration as default };
