import { createHash } from 'crypto';

var Hash;
((Hash2) => {
  function fast(input) {
    return createHash("sha1").update(input).digest("hex");
  }
  Hash2.fast = fast;
  function sha256(input) {
    return createHash("sha256").update(input).digest("hex");
  }
  Hash2.sha256 = sha256;
})(Hash || (Hash = {}));

export { Hash };
