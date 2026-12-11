import {
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  GetObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type SpacesConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
};

export class SpacesError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_CONFIGURED" | "OBJECT_MISSING" | "SIZE_MISMATCH" | "PROVIDER",
  ) {
    super(message);
    this.name = "SpacesError";
  }
}

export function getSpacesConfig(): SpacesConfig | null {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const region = process.env.S3_REGION?.trim();
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return {
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  };
}

export function assertSpacesConfigured(): SpacesConfig {
  const config = getSpacesConfig();
  if (!config) {
    throw new SpacesError(
      "DigitalOcean Spaces não está configurado no servidor (S3_*).",
      "NOT_CONFIGURED",
    );
  }
  return config;
}

let cachedClient: S3Client | null = null;
let cachedSignature: string | null = null;

function getClient(config: SpacesConfig): S3Client {
  const signature = `${config.endpoint}|${config.region}|${config.bucket}|${config.accessKeyId}|${config.forcePathStyle}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }
  cachedClient = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  cachedSignature = signature;
  return cachedClient;
}

export async function createPresignedPutUrl(input: {
  objectKey: string;
  mimeType: string;
  expiresInSeconds?: number;
}): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
  const config = assertSpacesConfigured();
  const expiresInSeconds = input.expiresInSeconds ?? 900;
  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: input.objectKey,
    ContentType: input.mimeType,
  });
  const uploadUrl = await getSignedUrl(getClient(config), command, { expiresIn: expiresInSeconds });
  return { uploadUrl, expiresInSeconds };
}

export async function createPresignedGetUrl(input: {
  objectKey: string;
  expiresInSeconds?: number;
}): Promise<{ playbackUrl: string; expiresInSeconds: number }> {
  const config = assertSpacesConfigured();
  const expiresInSeconds = input.expiresInSeconds ?? 300;
  const command = new GetObjectCommand({
    Bucket: config.bucket,
    Key: input.objectKey,
  });
  const playbackUrl = await getSignedUrl(getClient(config), command, {
    expiresIn: expiresInSeconds,
  });
  return { playbackUrl, expiresInSeconds };
}

export async function headObject(objectKey: string): Promise<{ contentLength: number; contentType?: string }> {
  const config = assertSpacesConfigured();
  try {
    const result = await getClient(config).send(
      new HeadObjectCommand({
        Bucket: config.bucket,
        Key: objectKey,
      }),
    );
    return {
      contentLength: result.ContentLength ?? 0,
      contentType: result.ContentType,
    };
  } catch (error) {
    const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
    const status =
      error && typeof error === "object" && "$metadata" in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined;
    if (name === "NotFound" || name === "NoSuchKey" || status === 404) {
      throw new SpacesError("Objeto não encontrado no Spaces.", "OBJECT_MISSING");
    }
    throw new SpacesError(
      error instanceof Error ? error.message : "Falha ao consultar objeto no Spaces.",
      "PROVIDER",
    );
  }
}

export async function deleteObject(objectKey: string): Promise<void> {
  const config = assertSpacesConfigured();
  await getClient(config).send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
    }),
  );
}

export async function listObjectKeys(prefix: string): Promise<string[]> {
  const config = assertSpacesConfigured();
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await getClient(config).send(
      new ListObjectsV2Command({
        Bucket: config.bucket,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const item of page.Contents ?? []) {
      if (item.Key) {
        keys.push(item.Key);
      }
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

export async function deletePrefix(prefix: string): Promise<number> {
  const keys = await listObjectKeys(prefix);
  await Promise.all(keys.map((key) => deleteObject(key)));
  return keys.length;
}
