import * as FileWrite from "./file-write.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { split } from '../../util/src/bom.mjs';
import '../../util/src/process.mjs';
import './environment/files.mjs';
import './environment/environment.mjs';
import { node as node$1, Service as Service$1, always } from './file-access.mjs';
import { node as node$2, Service as Service$2, syncTextBom, readOptionalText } from './file-mutation.mjs';
import { node as node$3, Service as Service$3 } from './formatter.mjs';
import { node as node$4, Service as Service$4, invocation } from './permission.mjs';
import { fileDiff } from './tool/plugin/file-diff.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$5 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$5()("@opencode/FileWrite") {
}
const layer = effect(
  Service,
  gen(function* () {
    const access = yield* Service$1;
    const fileMutation = yield* Service$2;
    const formatter = yield* Service$3;
    const permission = yield* Service$4;
    const target = fn("FileWrite.target")(function* (file, context) {
      const target2 = yield* access.resolve({ path: file, kind: "file" });
      yield* access.authorizeExternal([target2], context);
      return target2;
    });
    const authorize = fn("FileWrite.authorize")(function* (target2, context, preview) {
      yield* permission.assert({
        action: "edit",
        resources: [target2.resource],
        save: [always(target2)],
        metadata: preview ? { files: [preview] } : void 0,
        ...invocation(context)
      });
    });
    const commit = fn("FileWrite.commit")(function* (target2, content) {
      const written = yield* fileMutation.writeTextPreservingBom({ target: target2, content });
      if (!(yield* formatter.file(target2))) return written;
      return {
        ...written,
        formatted: yield* syncTextBom(target2.environment.files, target2.absolute, written.bom)
      };
    });
    const write = fn("FileWrite.write")(function* (input, context) {
      const resolved = yield* target(input.path, context);
      return yield* gen(function* () {
        const current = yield* readOptionalText(resolved.environment.files, resolved.absolute);
        yield* authorize(
          resolved,
          context,
          fileDiff(resolved.resource, current?.text ?? "", split(input.content).text, current ? "modified" : "added")
        );
        return yield* commit(resolved, input.content);
      }).pipe(fileMutation.withLock([resolved]));
    });
    return Service.of({ target, authorize, commit, write });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4]
});

export { Service, node };
