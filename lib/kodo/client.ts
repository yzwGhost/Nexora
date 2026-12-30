import "server-only";

import * as qiniu from "qiniu";

export const UPLOAD_TOKEN_TTL_SECONDS = 10 * 60;
export const PRIVATE_URL_TTL_SECONDS = 5 * 60;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif", "text/markdown"] as const;

export class KodoConfigurationError extends Error {
  constructor() { super("Kodo storage configuration is incomplete."); this.name = "KodoConfigurationError"; }
}

export class KodoObjectValidationError extends Error {
  constructor() { super("The uploaded object could not be validated."); this.name = "KodoObjectValidationError"; }
}

type KodoConfig = { accessKey: string; bucket: string; secretKey: string; uploadHost: string; zone: string };
function readKodoConfig(): KodoConfig {
  const accessKey = process.env.QINIU_ACCESS_KEY;
  const secretKey = process.env.QINIU_SECRET_KEY;
  const bucket = process.env.QINIU_BUCKET;
  const zone = process.env.QINIU_ZONE;
  const uploadHost = process.env.QINIU_UPLOAD_HOST;
  if (!accessKey || !secretKey || !bucket || !zone || !uploadHost) throw new KodoConfigurationError();
  return { accessKey, bucket, secretKey, uploadHost, zone };
}


function createSdkConfig(zone: string) {
  const regions: Record<string, unknown> = { as0: qiniu.zone.Zone_as0, na0: qiniu.zone.Zone_na0, z0: qiniu.zone.Zone_z0, z1: qiniu.zone.Zone_z1, z2: qiniu.zone.Zone_z2 };
  const provider = regions[zone];
  if (!provider) throw new KodoConfigurationError();
  const sdkConfig = new qiniu.conf.Config();
  sdkConfig.zone = provider;
  return sdkConfig;
}

function extensionForMimeType(mimeType: string) {
  return ({ "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "text/markdown": "md" } as Record<string, string>)[mimeType];
}


let privateBaseUrlPromise: Promise<string> | null = null;

async function probeBaseUrl(baseUrl: string) {
  try {
    const response = await fetch(baseUrl, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    return response.status > 0;
  } catch {
    return false;
  }
}

async function resolvePrivateBaseUrl() {
  const config = readKodoConfig();
  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const bucketManager = new qiniu.rs.BucketManager(mac, createSdkConfig(config.zone)) as unknown as { listBucketDomains: (bucket: string) => Promise<{ data?: Array<{ domain?: string }> }> };
  const result = await bucketManager.listBucketDomains(config.bucket);
  const domains = (result.data ?? []).map((item) => item.domain?.trim().replace(/^https?:\/\//, "").replace(/\/$/, "")).filter((domain): domain is string => Boolean(domain));
  const candidates = domains.flatMap((domain) => [`https://${domain}`, `http://${domain}`]);
  if (candidates.length === 0) throw new KodoConfigurationError();
  for (const candidate of candidates) if (await probeBaseUrl(candidate)) return candidate;
  return candidates[0];
}

function getPrivateBaseUrl() {
  if (!privateBaseUrlPromise) {
    privateBaseUrlPromise = resolvePrivateBaseUrl().catch((error) => {
      privateBaseUrlPromise = null;
      throw error;
    });
  }
  return privateBaseUrlPromise;
}

export function buildObjectKey(userId: string, documentId: string, versionNumber: number, mimeType: string) {
  const extension = extensionForMimeType(mimeType);
  if (!extension || !Number.isSafeInteger(versionNumber) || versionNumber < 1) throw new Error("Unsupported upload metadata.");
  return `nexora/${userId}/${documentId}/versions/${versionNumber}-${crypto.randomUUID()}.${extension}`;
}

export function createUploadCredential(input: { documentId: string; mimeType: string; userId: string; versionNumber: number }) {
  const key = buildObjectKey(input.userId, input.documentId, input.versionNumber, input.mimeType);
  return createUploadCredentialForKey({ key, mimeType: input.mimeType });
}

export function createUploadCredentialForKey(input: { key: string; mimeType: string; sizeBytes?: number; overwrite?: boolean }) {
  const config = readKodoConfig();
  if (!ALLOWED_MIME_TYPES.includes(input.mimeType as (typeof ALLOWED_MIME_TYPES)[number])) throw new Error("Unsupported upload metadata.");
  if (input.sizeBytes !== undefined && (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > MAX_UPLOAD_BYTES)) throw new Error("Unsupported upload metadata.");
  createSdkConfig(config.zone);
  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const policy = new qiniu.rs.PutPolicy({
    expires: UPLOAD_TOKEN_TTL_SECONDS,
    fsizeLimit: input.sizeBytes && input.sizeBytes > 0 ? input.sizeBytes : MAX_UPLOAD_BYTES,
    ...(input.sizeBytes && input.sizeBytes > 0 ? { fsizeMin: input.sizeBytes } : {}),
    insertOnly: input.overwrite ? 0 : 1,
    mimeLimit: input.mimeType === "text/markdown" ? "text/markdown;text/plain;text/x-markdown;application/octet-stream" : input.mimeType,
    scope: `${config.bucket}:${input.key}`,
  });
  const uploadToken = policy.uploadToken(mac);
  return {
    expiresAt: new Date(Date.now() + UPLOAD_TOKEN_TTL_SECONDS * 1000).toISOString(),
    key: input.key,
    token: uploadToken,
    uploadUrl: config.uploadHost.startsWith("http://") || config.uploadHost.startsWith("https://") ? config.uploadHost : `https://${config.uploadHost}`,
  };
}

export async function deleteStoredObject(key: string) {
  const config = readKodoConfig();
  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const bucketManager = new qiniu.rs.BucketManager(mac, createSdkConfig(config.zone)) as unknown as { delete: (bucket: string, objectKey: string) => Promise<{ ok: () => boolean }> };
  const result = await bucketManager.delete(config.bucket, key);
  if (!result.ok()) throw new KodoObjectValidationError();
}

export async function getStoredObjectMetadata(key: string) {
  const config = readKodoConfig();
  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const bucketManager = new qiniu.rs.BucketManager(mac, createSdkConfig(config.zone)) as unknown as { stat: (bucket: string, objectKey: string) => Promise<{ data: { fsize?: number; mimeType?: string }; ok: () => boolean }> };
  const result = await bucketManager.stat(config.bucket, key);
  if (!result.ok() || typeof result.data.fsize !== "number" || typeof result.data.mimeType !== "string") throw new KodoObjectValidationError();
  return { mimeType: result.data.mimeType, sizeBytes: result.data.fsize };
}

export async function getStoredObjectBytes(key: string, expectedSizeBytes: number) {
  const { url } = await createPrivateDownloadUrl(key);
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store" });
  } catch {
    throw new KodoObjectValidationError();
  }
  if (!response.ok) throw new KodoObjectValidationError();
  const bytes = new Uint8Array(await response.arrayBuffer());
  void expectedSizeBytes;
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new KodoObjectValidationError();
  return bytes;
}

export async function createPrivateDownloadUrl(key: string) {
  const config = readKodoConfig();
  const baseUrl = await getPrivateBaseUrl();
  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const deadline = Math.floor(Date.now() / 1000) + PRIVATE_URL_TTL_SECONDS;
  const bucketManager = new qiniu.rs.BucketManager(mac, createSdkConfig(config.zone));
  return { expiresAt: new Date(deadline * 1000).toISOString(), url: bucketManager.privateDownloadUrl(baseUrl, key, deadline) };
}
