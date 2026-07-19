import { describe, expect, it } from "vitest";
import { validateSettingsInput, type SettingsInput } from "./validate";

const valid: SettingsInput = {
  businessName: "MyaThida Billiards",
  hourlyRate: 6000,
  minMinutes: 30,
  incrementMinutes: 10,
  graceMinutes: 5,
};

describe("validateSettingsInput", () => {
  it("accepts valid input", () => {
    expect(validateSettingsInput(valid)).toBeNull();
  });

  it("rejects a blank business name", () => {
    expect(validateSettingsInput({ ...valid, businessName: "" })).not.toBeNull();
  });

  it("rejects a negative number", () => {
    expect(validateSettingsInput({ ...valid, hourlyRate: -1 })).not.toBeNull();
  });

  it("rejects NaN (blank numeric field)", () => {
    expect(validateSettingsInput({ ...valid, hourlyRate: Number("not-a-number") })).not.toBeNull();
  });

  it("rejects min_minutes of 0 — would divide-by-zero downstream", () => {
    expect(validateSettingsInput({ ...valid, minMinutes: 0 })).not.toBeNull();
  });

  it("rejects increment_minutes of 0 — would divide-by-zero in checkout_session", () => {
    expect(validateSettingsInput({ ...valid, incrementMinutes: 0 })).not.toBeNull();
  });

  it("allows grace_minutes of 0 (a real, valid 'no grace' setting)", () => {
    expect(validateSettingsInput({ ...valid, graceMinutes: 0 })).toBeNull();
  });
});
