import path__default from 'path';
import { readFile, mkdir, writeFile, rm, rename, appendFile } from 'fs/promises';

function readText(filePath) {
  return readFile(filePath, "utf8");
}
async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}
async function writeText(filePath, content) {
  await mkdir(path__default.dirname(filePath), { recursive: true });
  await writeFile(filePath, content);
}
async function appendText(filePath, content) {
  await mkdir(path__default.dirname(filePath), { recursive: true });
  await appendFile(filePath, content);
}
async function writeJsonAtomic(filePath, value) {
  await mkdir(path__default.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(value)).catch(async (error) => {
    await rm(temporary, { force: true }).catch(() => void 0);
    throw error;
  });
  await replace(temporary, filePath).catch(async (error) => {
    await rm(temporary, { force: true }).catch(() => void 0);
    throw error;
  });
}
async function replace(source, target, attempt = 0) {
  return rename(source, target).catch(async (error) => {
    if (attempt >= 20 || !["EPERM", "EACCES", "EBUSY"].includes(error?.code)) throw error;
    await Bun.sleep(10);
    return replace(source, target, attempt + 1);
  });
}

export { appendText, readJson, readText, writeJsonAtomic, writeText };
