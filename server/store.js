import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const EMPTY = { users: [], orders: [], webhooks: [] };

export async function loadStore(path) {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8'));
    for (const key of Object.keys(EMPTY)) {
      if (!Array.isArray(parsed[key])) parsed[key] = [];
    }
    return parsed;
  } catch (error) {
    if (error.code === 'ENOENT') return structuredClone(EMPTY);
    throw error;
  }
}

let queue = Promise.resolve();

export function withStore(path, mutator) {
  const run = async () => {
    const data = await loadStore(path);
    const result = await mutator(data);
    await mkdir(dirname(path), { recursive: true });
    const tmp = `${path}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    await rename(tmp, path);
    return result;
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}
