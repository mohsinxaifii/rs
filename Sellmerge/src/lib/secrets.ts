import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.SELLMERGE_DATA_DIR ?? path.join(process.cwd(), ".data");
let cached: string | null = null;

/**
 * The app secret signs login sessions and encrypts stored platform credentials.
 * Set SESSION_SECRET in production. In development a random one is created once
 * in .data/ so logins and stored credentials survive restarts.
 */
export function appSecret(): string {
  if (cached) return cached;
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv && fromEnv.length >= 32) return (cached = fromEnv);
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set (at least 32 characters) in production.");
  }
  const file = path.join(DATA_DIR, "dev-secret.key");
  if (!fs.existsSync(file)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    try {
      fs.writeFileSync(file, crypto.randomBytes(48).toString("base64url"), { mode: 0o600, flag: "wx" });
    } catch (err) {
      // The web server and the worker can start at the same moment; keep whichever won.
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    }
  }
  return (cached = fs.readFileSync(file, "utf8").trim());
}

function key(purpose: string): Buffer {
  return crypto.createHash("sha256").update(`${appSecret()}:${purpose}`).digest();
}

export function sessionKey(): Uint8Array {
  return new Uint8Array(key("session"));
}

/** AES-256-GCM. Output: base64url(iv | tag | ciphertext). */
export function encryptJson(value: unknown): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key("credentials"), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function decryptJson<T>(sealed: string): T {
  const raw = Buffer.from(sealed, "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key("credentials"), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  return JSON.parse(text) as T;
}
