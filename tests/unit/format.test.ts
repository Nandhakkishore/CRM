import { describe, expect, it } from "vitest";
import {
  formatDateIST,
  formatDateTimeIST,
  formatINRFromPaise,
  getISTDayBoundsUTC,
  paiseToRupeesString,
  parseISTDateTimeInput,
  rupeesToPaise,
} from "@/lib/format";

describe("Formatting & Asia/Kolkata IST utilities", () => {
  it("formats dates in DD/MM/YYYY Asia/Kolkata", () => {
    // 2026-12-23T20:00:00Z is 2026-12-24 01:30 IST
    expect(formatDateIST("2026-12-23T20:00:00Z")).toBe("24/12/2026");
    expect(formatDateTimeIST("2026-12-23T20:00:00Z")).toBe("24/12/2026, 01:30");
  });

  it("computes exact UTC bounds for an IST day", () => {
    const ref = new Date("2026-12-23T19:00:00Z"); // 24 Dec 2026 00:30 IST
    const { start, end, dateKey } = getISTDayBoundsUTC(ref);
    expect(dateKey).toBe("2026-12-24");
    expect(start.toISOString()).toBe("2026-12-23T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-24T18:29:59.999Z");
  });

  it("round-trips IST datetime-local inputs to UTC", () => {
    const utc = parseISTDateTimeInput("2026-12-24T09:30");
    expect(utc?.toISOString()).toBe("2026-12-24T04:00:00.000Z");
  });

  it("formats INR values from integer paise accurately", () => {
    expect(formatINRFromPaise(123456700n)).toBe("₹12,34,567");
    expect(formatINRFromPaise(15050n)).toBe("₹150.50");
    expect(rupeesToPaise("12,34,567.89")).toBe(123456789n);
    expect(paiseToRupeesString(123456789n)).toBe("1234567.89");
    expect(paiseToRupeesString(500000n)).toBe("5000");
  });
});
