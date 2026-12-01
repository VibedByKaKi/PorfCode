import * as SessionStored from "./stored.mjs";
import { MediaRef, FileAttachment } from '../../../schema/src/prompt.mjs';
import { optional } from '../../../schema/src/schema.mjs';
import { UserPayload as UserPayload$1 } from '../../../schema/src/session-inbox.mjs';
import { FileContent } from '../../../schema/src/tool.mjs';
import { User as User$1 } from '../../../schema/src/session-message.mjs';
import { Struct, Array as ArraySchema, Union } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Ref = MediaRef;
const refHash = (ref2) => ref2.slice("media:".length);
const ref = (hash) => `media:${hash}`;
const { data: _, ...attachment } = FileAttachment.fields;
const FileRef = Struct({ ...attachment, uri: Ref });
const File = Union([FileAttachment, FileRef]);
const ToolFileRef = Struct({ ...FileContent.fields, uri: Ref });
const files = ArraySchema(File).pipe(optional);
const UserPayload = Struct({ ...UserPayload$1.fields, files });
const User = Struct({ ...User$1.fields, files });

export { File, FileRef, Ref, ToolFileRef, User, UserPayload, ref, refHash };
