import { fail } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const porfcodeDisabled = () => fail(new Error("This command is not available in PorfCode: Porffor cannot compile it yet."));

export { porfcodeDisabled as default };
