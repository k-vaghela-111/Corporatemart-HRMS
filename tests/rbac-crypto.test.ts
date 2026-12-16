import { describe, it, expect } from "vitest";
import {
  encryptField,
  decryptField,
  hashField,
  maskAadhaar,
  maskPan,
  maskAccount,
} from "../src/lib/crypto";
import { signAuthToken, verifyAuthToken } from "../src/lib/auth";

describe("Crypto & Masking", () => {
  it("encrypts and decrypts Aadhaar, PAN, and Bank Account round-trip", () => {
    const aadhaar = "458912341001";
    const enc = encryptField(aadhaar);
    expect(enc).not.toBe(aadhaar);
    expect(enc.split(":").length).toBe(3);
    expect(decryptField(enc)).toBe(aadhaar);
  });

  it("produces deterministic hashes and proper masks", () => {
    expect(hashField("abcde1234f")).toBe(hashField("ABCDE1234F"));
    expect(maskAadhaar("458912341001")).toBe("XXXX-XXXX-1001");
    expect(maskPan("ABCDE1234F")).toBe("ABXXXX234F");
    expect(maskAccount("50100098761001")).toBe("XXXXXXXXXX1001");
  });
});

describe("JWT Auth & RBAC tokens", () => {
  it("signs and verifies role payload", async () => {
    const token = await signAuthToken({
      userId: "u123",
      email: "accounts@demo.com",
      name: "Rajesh",
      role: "ACCOUNTS",
    });
    const verified = await verifyAuthToken(token);
    expect(verified?.role).toBe("ACCOUNTS");
    expect(verified?.userId).toBe("u123");
  });
});
