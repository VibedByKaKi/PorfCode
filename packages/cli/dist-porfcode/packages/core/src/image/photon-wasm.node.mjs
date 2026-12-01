import { createRequire } from 'node:module';

const photonWasm = process.env.OPENCODE_PHOTON_WASM_PATH ?? createRequire(import.meta.url).resolve("@silvia-odwyer/photon-node/photon_rs_bg.wasm");

export { photonWasm as default };
