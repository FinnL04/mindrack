import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptToken, encryptToken, signState, verifyState } from "@/lib/mindtrack/stravaCrypto.server";

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("STRAVA_ENCRYPTION_SECRET", "test-only-encryption-key-not-a-real-credential");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("Strava credential protection", () => {
  it("stores ciphertext rather than plaintext and decrypts only with the same key", async () => {
    const stored = await encryptToken("test-provider-token");
    expect(stored).not.toContain("test-provider-token");
    expect(await decryptToken(stored)).toBe("test-provider-token");
    vi.stubEnv("STRAVA_ENCRYPTION_SECRET", "different-test-only-key");
    await expect(decryptToken(stored)).rejects.toThrow();
  });
  it("binds consent to the authenticated account and rejects tampering", async () => {
    const state = await signState("account-a", "nonce");
    await expect(verifyState(state, "account-a")).resolves.toBeUndefined();
    await expect(verifyState(state, "account-b")).rejects.toThrow();
    await expect(verifyState(`X${state}`, "account-a")).rejects.toThrow();
  });
  it("rejects consent older than ten minutes", async () => {
    const state = await signState("account-a", "nonce");
    const now = Date.now();
    const spy = vi.spyOn(Date, "now").mockReturnValue(now + 601_000);
    try { await expect(verifyState(state, "account-a")).rejects.toThrow(); }
    finally { spy.mockRestore(); }
  });
});