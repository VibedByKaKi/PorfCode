import { createRequire } from 'node:module';

const name = "@number0/iroh";
const loadBinding = async () => createRequire(import.meta.url)(name);

export { loadBinding as default };
