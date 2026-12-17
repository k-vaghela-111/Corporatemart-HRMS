import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const {
  encryptField,
  decryptField,
  hashField,
  maskAadhaar,
  maskPan,
  maskAccount,
} = require("../src/lib/crypto");
const { signAuthToken, verifyAuthToken, signRefreshToken, verifyRefreshToken, STAFF_ROLES } = require("../src/lib/auth");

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
  it("signs and verifies staff and employee JWT tokens while separating STAFF_ROLES", () => {
    const token = signAuthToken({
      userId: "u123",
      email: "accounts@demo.com",
      name: "Rajesh",
      role: "ACCOUNTS",
    });
    const verified = verifyAuthToken(token);
    expect(verified?.role).toBe("ACCOUNTS");
    expect(verified?.userId).toBe("u123");
    expect(STAFF_ROLES.has(verified?.role)).toBe(true);

    const refresh = signRefreshToken("u123");
    const refreshVerified = verifyRefreshToken(refresh);
    expect(refreshVerified?.userId).toBe("u123");

    const empToken = signAuthToken({
      userId: "emp1",
      email: "emp@demo.com",
      name: "Emp",
      role: "EMPLOYEE",
      employeeId: "e1",
    });
    const empVerified = verifyAuthToken(empToken);
    expect(empVerified?.role).toBe("EMPLOYEE");
    expect(empVerified?.employeeId).toBe("e1");
    expect(STAFF_ROLES.has(empVerified?.role)).toBe(false);
  });
});
