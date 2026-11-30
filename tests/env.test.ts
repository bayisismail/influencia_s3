import { afterEach, describe, expect, it } from "vitest";
import { publicEnv, razorpayConfigured, supabasePublicEnv } from "@/lib/env";

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });

describe("env", () => {
  it("rejects missing public vars", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(() => publicEnv()).toThrow();
  });
  it("does not require the site URL to configure Supabase clients", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "public-anon-key";
    expect(supabasePublicEnv()).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-anon-key",
    });
  });
  it("razorpay is optional", () => {
    delete process.env.RAZORPAY_KEY_ID;
    expect(razorpayConfigured()).toBe(false);
  });
});
