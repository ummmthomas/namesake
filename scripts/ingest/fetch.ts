import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

// Downloads are cached in data/raw so re-running the ingest doesn't hit the publishers again.
const CACHE = path.join(process.cwd(), "data", "raw");
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const UA = "namesake-ingest/1.0 (open-data baby-name statistics importer)";

export interface Request {
  /** sent as a JSON POST */
  body?: unknown;
  accept?: string;
}

export async function getBytes(urlOrPath: string, { body, accept }: Request = {}): Promise<Uint8Array> {
  if (!/^https?:\/\//.test(urlOrPath)) return new Uint8Array(await readFile(urlOrPath));
  await mkdir(CACHE, { recursive: true });
  const ext = (urlOrPath.match(/\.(csv|xlsx|zip|json|txt)(\?|$)/i)?.[1] ?? "bin").toLowerCase();
  const file = path.join(CACHE, createHash("sha1").update(urlOrPath + (body ? JSON.stringify(body) : "") + (accept ?? "")).digest("hex").slice(0, 16) + "." + ext);
  try {
    const s = await stat(file);
    if (Date.now() - s.mtimeMs < MAX_AGE_MS) return new Uint8Array(await readFile(file));
  } catch {}
  console.log(`  ↓ ${urlOrPath}`);
  const res = await fetch(urlOrPath, {
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    // fetch sends "accept-language: *" by default, which the Swiss API answers with a 500
    headers: { "user-agent": UA, "accept-language": "en", ...(accept ? { accept } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    redirect: "follow", signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${urlOrPath}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  await writeFile(file, buf);
  return buf;
}

export async function getJSON(url: string, req?: Request): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await getBytes(url, req)));
}
