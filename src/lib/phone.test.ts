import { describe, expect, it } from "vitest";
import { normalizePhone, isValidMyanmarPhone, phoneToEmail } from "./phone";

describe("normalizePhone", () => {
  it("strips spaces, dashes, and a plus sign", () => {
    expect(normalizePhone("09-123 456 789")).toBe("09123456789");
    expect(normalizePhone("+959123456789")).toBe("959123456789");
  });

  it("returns empty string for non-digit input", () => {
    expect(normalizePhone("abc")).toBe("");
  });
});

describe("isValidMyanmarPhone", () => {
  it("accepts a 9-prefixed 09 number", () => {
    expect(isValidMyanmarPhone("091234567")).toBe(true);
  });

  it("accepts numbers without the 09 prefix as long as length fits", () => {
    expect(isValidMyanmarPhone("9123456")).toBe(true);
  });

  it("rejects too-short input", () => {
    expect(isValidMyanmarPhone("12345")).toBe(false);
  });

  it("rejects too-long input", () => {
    expect(isValidMyanmarPhone("091234567890123")).toBe(false);
  });

  it("rejects empty input", () => {
    expect(isValidMyanmarPhone("")).toBe(false);
  });
});

describe("phoneToEmail", () => {
  it("builds the synthetic email from digits", () => {
    expect(phoneToEmail("091234567")).toBe("091234567@akoatp-staff.com");
  });
});
