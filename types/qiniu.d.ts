declare module "qiniu" {
  namespace qiniu {
    namespace auth { namespace digest { class Mac { constructor(accessKey: string, secretKey: string); } } }
    namespace rs { class PutPolicy { constructor(options: { expires: number; fsizeLimit: number; insertOnly: number; mimeLimit: string; scope: string }); uploadToken(mac: auth.digest.Mac): string; } class BucketManager { constructor(mac: auth.digest.Mac, config: conf.Config); privateDownloadUrl(domain: string, key: string, deadline: number): string; listBucketDomains(bucket: string): Promise<{ data?: Array<{ domain?: string }> }>; } }
    namespace conf { class Config { zone?: unknown; } }
    namespace zone { const Zone_z0: unknown; const Zone_z1: unknown; const Zone_z2: unknown; const Zone_na0: unknown; const Zone_as0: unknown; }
  }
  export = qiniu;
}
