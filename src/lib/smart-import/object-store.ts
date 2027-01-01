import { createHash, createHmac } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export interface ObjectStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Buffer>;
}

class LocalObjectStore implements ObjectStore {
  constructor(private readonly root: string) {}

  private resolve(key: string) {
    const safe = key.replace(/[^a-zA-Z0-9._/-]/g, "_");
    return path.join(this.root, safe);
  }

  async put(key: string, bytes: Uint8Array) {
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }

  async get(key: string) {
    return readFile(this.resolve(key));
  }
}

function hmac(key: Buffer | string, value: string) {
  return createHmac("sha256", key).update(value).digest();
}

class S3ObjectStore implements ObjectStore {
  constructor(
    private readonly bucket: string,
    private readonly region: string,
    private readonly endpoint: string,
    private readonly accessKey: string,
    private readonly secretKey: string,
  ) {}

  private url(key: string) {
    return `${this.endpoint.replace(/\/$/, "")}/${this.bucket}/${key}`;
  }

  private headers(method: string, key: string, body: Uint8Array) {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const date = amzDate.slice(0, 8);
    const payloadHash = createHash("sha256").update(body).digest("hex");
    const host = new URL(this.url(key)).host;
    const canonical = `${method}\n/${this.bucket}/${key}\n\nhost:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n\nhost;x-amz-content-sha256;x-amz-date\n${payloadHash}`;
    const scope = `${date}/${this.region}/s3/aws4_request`;
    const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${createHash("sha256").update(canonical).digest("hex")}`;
    const signingKey = hmac(hmac(hmac(hmac(`AWS4${this.secretKey}`, date), this.region), "s3"), "aws4_request");
    const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
    return {
      host,
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      authorization: `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    };
  }

  async put(key: string, bytes: Uint8Array) {
    const res = await fetch(this.url(key), { method: "PUT", headers: this.headers("PUT", key, bytes), body: Buffer.from(bytes) });
    if (!res.ok) throw new Error(`Object store put failed (${res.status}).`);
  }

  async get(key: string) {
    const res = await fetch(this.url(key), { method: "GET", headers: this.headers("GET", key, new Uint8Array()) });
    if (!res.ok) throw new Error(`Object store get failed (${res.status}).`);
    return Buffer.from(await res.arrayBuffer());
  }
}

export function getObjectStore(): ObjectStore {
  if (process.env.SMART_IMPORT_OBJECT_STORE === "s3") {
    const bucket = process.env.SMART_IMPORT_S3_BUCKET?.trim();
    const accessKey = process.env.SMART_IMPORT_S3_ACCESS_KEY?.trim();
    const secretKey = process.env.SMART_IMPORT_S3_SECRET_KEY?.trim();
    if (!bucket || !accessKey || !secretKey) {
      throw new Error("S3 object store is selected but bucket credentials are missing.");
    }
    return new S3ObjectStore(
      bucket,
      process.env.SMART_IMPORT_S3_REGION?.trim() || "us-east-1",
      process.env.SMART_IMPORT_S3_ENDPOINT?.trim() || `https://s3.${process.env.SMART_IMPORT_S3_REGION?.trim() || "us-east-1"}.amazonaws.com`,
      accessKey,
      secretKey,
    );
  }
  return new LocalObjectStore(process.env.SMART_IMPORT_LOCAL_DIR?.trim() || path.join(process.cwd(), "var", "smart-import"));
}
