const migration = {
  id: "20260910120000_clear_v1_session_permission",
  statements: [`UPDATE \`session_v2\` SET \`permission\` = NULL;`]
};

export { migration as default };
