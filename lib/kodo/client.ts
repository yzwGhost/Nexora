import "server-only";

import * as qiniu from "qiniu";

export const UPLOAD_TOKEN_TTL_SECONDS = 10 * 60;
export const PRIVATE_URL_TTL_SECONDS = 5 * 60;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif", "text/markdown"] as const;

export class KodoConfigurationError extends Error {
  constructor() { super("Kodo storage configuration is incomplete."); this.name = "KodoConfigurationError"; }
}

type KodoConfig = { accessKey: string; bucket: string; privateDomain: string; secretKey: string; uploadHost: string; zone: string };

function readKodoConfig(): KodoConfig {
  const accessKey = process.env.QINIU_ACCESS_KEY;
  const secretKey = process.env.QINIU_SECRET_KEY;
  const bucket = process.env.QINIU_BUCKET;
  const zone = process.env.QINIU_ZONE;
  const uploadHost = process.env.QINIU_UPLOAD_HOST;
  const privateDomain = process.env.QINIU_PRIVATE_DOMAIN;
  if (!accessKey || !secretKey || !bucket || !zone || !uploadHost || !privateDomain) throw new KodoConfigurationError();
  return { accessKey, bucket, privateDomain, secretKey, uploadHost, zone };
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

export function buildObjectKey(userId: string, documentId: string, versionNumber: number, mimeType: string) {
  const extension = extensionForMimeType(mimeType);
  if (!extension || !Number.isSafeInteger(versionNumber) || versionNumber < 1) throw new Error("Unsupported upload metadata.");
  return `nexora/${userId}/${documentId}/versions/${versionNumber}-${crypto.randomUUID()}.${extension}`;
}

export function createUploadCredential(input: { documentId: string; mimeType: string; userId: string; versionNumber: number }) {
  const config = readKodoConfig();
  if (!ALLOWED_MIME_TYPES.includes(input.mimeType as (typeof ALLOWED_MIME_TYPES)[number])) throw new Error("Unsupported upload metadata.");
  const key = buildObjectKey(input.userId, input.documentId, input.versionNumber, input.mimeType);
  createSdkConfig(config.zone);
  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const policy = new qiniu.rs.PutPolicy({ expires: UPLOAD_TOKEN_TTL_SECONDS, fsizeLimit: MAX_UPLOAD_BYTES, insertOnly: 1, mimeLimit: ALLOWED_MIME_TYPES.join(";"), scope: `${config.bucket}:${key}` });
  const uploadToken = policy.uploadToken(mac);
  return { expiresAt: new Date(Date.now() + UPLOAD_TOKEN_TTL_SECONDS * 1000).toISOString(), key, token: uploadToken, uploadHost: config.uploadHost };
}

export function createPrivateDownloadUrl(key: string) {
  const config = readKodoConfig();
  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const deadline = Math.floor(Date.now() / 1000) + PRIVATE_URL_TTL_SECONDS;
  const bucketManager = new qiniu.rs.BucketManager(mac, createSdkConfig(config.zone));
  return { expiresAt: new Date(deadline * 1000).toISOString(), url: bucketManager.privateDownloadUrl(config.privateDomain.replace(/\/$/, ""), key, deadline) };
}
