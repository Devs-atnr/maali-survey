import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { isSafeStorageKey } from "./files";

type StoredObject = { bytes: Uint8Array; contentType: string };

interface StorageDriver {
  name: "local" | "r2";
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  remove(key: string): Promise<void>;
  signedUrl(key: string, ttlSeconds: number): Promise<string>;
}

export function storageDriverName(): "local" | "r2" {
  return process.env.STORAGE_DRIVER === "r2" ? "r2" : "local";
}

function signingSecret() {
  const secret = process.env.FILE_SIGNING_SECRET || process.env.SHOPIFY_API_SECRET;
  if (!secret) throw new Error("FILE_SIGNING_SECRET is not configured.");
  return secret;
}

function signature(key: string, expires: number) {
  return createHmac("sha256", signingSecret())
    .update(`${key}\n${expires}`)
    .digest("base64url");
}

export function verifyFileSignature(key: string, expires: number, given: string) {
  if (!isSafeStorageKey(key) || !Number.isFinite(expires)) return false;
  if (expires * 1000 < Date.now()) return false;
  const expected = Buffer.from(signature(key, expires));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function appUrl() {
  return (process.env.SHOPIFY_APP_URL || "").replace(/\/$/, "");
}

function localRoot() {
  return path.resolve(process.env.STORAGE_DIR || "./storage");
}

function localPath(key: string) {
  if (!isSafeStorageKey(key)) throw new Error("Invalid storage key.");
  const root = localRoot();
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key.");
  return full;
}

const localDriver: StorageDriver = {
  name: "local",
  async put(key, bytes, contentType) {
    const full = localPath(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, bytes);
    await writeFile(`${full}.type`, contentType);
  },
  async get(key) {
    const full = localPath(key);
    try {
      const [bytes, contentType] = await Promise.all([
        readFile(full),
        readFile(`${full}.type`, "utf8").catch(() => "application/octet-stream"),
      ]);
      return { bytes: new Uint8Array(bytes), contentType };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  },
  async remove(key) {
    const full = localPath(key);
    await rm(full, { force: true });
    await rm(`${full}.type`, { force: true });
  },
  async signedUrl(key, ttlSeconds) {
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    const params = new URLSearchParams({
      key,
      exp: String(expires),
      sig: signature(key, expires),
    });
    return `${appUrl()}/files?${params}`;
  },
};

let r2Client: S3Client | null = null;

function r2() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error(
      "STORAGE_DRIVER is r2 but R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY or R2_BUCKET is missing.",
    );
  }
  r2Client ??= new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  return { client: r2Client, bucket: R2_BUCKET };
}

const r2Driver: StorageDriver = {
  name: "r2",
  async put(key, bytes, contentType) {
    const { client, bucket } = r2();
    await client.send(
      new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: contentType }),
    );
  },
  async get(key) {
    const { client, bucket } = r2();
    try {
      const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!result.Body) return null;
      return {
        bytes: await result.Body.transformToByteArray(),
        contentType: result.ContentType || "application/octet-stream",
      };
    } catch (error) {
      if ((error as { name?: string }).name === "NoSuchKey") return null;
      throw error;
    }
  },
  async remove(key) {
    const { client, bucket } = r2();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  },
  async signedUrl(key, ttlSeconds) {
    const { client, bucket } = r2();
    return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
      expiresIn: ttlSeconds,
    });
  },
};

function driver(): StorageDriver {
  return storageDriverName() === "r2" ? r2Driver : localDriver;
}

export function newStorageKey(parts: string[], extension: string) {
  return [...parts, `${randomUUID()}.${extension}`].join("/");
}

export function putObject(key: string, bytes: Uint8Array, contentType: string) {
  return driver().put(key, bytes, contentType);
}

export function getObject(key: string) {
  return driver().get(key);
}

export function deleteObject(key: string) {
  return driver().remove(key);
}

export const DEFAULT_FILE_TTL_SECONDS = 15 * 60;

export function signedFileUrl(key: string, ttlSeconds = DEFAULT_FILE_TTL_SECONDS) {
  return driver().signedUrl(key, ttlSeconds);
}
