import { afterEach, describe, expect, it } from "vitest";

import { getSpacesConfig } from "@/lib/storage/spaces";

const KEYS = [
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_FORCE_PATH_STYLE",
] as const;

const backup = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of KEYS) {
    const value = backup[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("getSpacesConfig", () => {
  it("retorna null sem credenciais", () => {
    for (const key of KEYS) {
      delete process.env[key];
    }
    expect(getSpacesConfig()).toBeNull();
  });

  it("lê configuração completa", () => {
    process.env.S3_ENDPOINT = "https://nyc3.digitaloceanspaces.com";
    process.env.S3_REGION = "nyc3";
    process.env.S3_BUCKET = "lingvya";
    process.env.S3_ACCESS_KEY_ID = "key";
    process.env.S3_SECRET_ACCESS_KEY = "secret";
    process.env.S3_FORCE_PATH_STYLE = "true";
    expect(getSpacesConfig()).toEqual({
      endpoint: "https://nyc3.digitaloceanspaces.com",
      region: "nyc3",
      bucket: "lingvya",
      accessKeyId: "key",
      secretAccessKey: "secret",
      forcePathStyle: true,
    });
  });
});
