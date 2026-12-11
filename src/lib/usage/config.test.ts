import { afterEach, describe, expect, it } from "vitest";

import { areUsageLimitsEnabled, defaultPlanCode } from "@/lib/usage/config";

const backup = {
  USAGE_LIMITS_ENABLED: process.env.USAGE_LIMITS_ENABLED,
  DEFAULT_PLAN_CODE: process.env.DEFAULT_PLAN_CODE,
};

afterEach(() => {
  process.env.USAGE_LIMITS_ENABLED = backup.USAGE_LIMITS_ENABLED;
  process.env.DEFAULT_PLAN_CODE = backup.DEFAULT_PLAN_CODE;
});

describe("usage config", () => {
  it("limites desligados por padrão", () => {
    delete process.env.USAGE_LIMITS_ENABLED;
    expect(areUsageLimitsEnabled()).toBe(false);
  });

  it("lê plano padrão", () => {
    delete process.env.DEFAULT_PLAN_CODE;
    expect(defaultPlanCode()).toBe("internal_test");
    process.env.DEFAULT_PLAN_CODE = "free";
    expect(defaultPlanCode()).toBe("free");
  });
});
