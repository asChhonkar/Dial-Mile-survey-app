import { describe, expect, it } from "vitest";
import { maskPhone } from "@/lib/analytics/mask";

describe("maskPhone", () => {
  it("keeps first 2 and last 2 digits of a 10-digit number", () => {
    expect(maskPhone("9876543212")).toBe("98xxxxxx12");
  });
  it("drops a +91 / 91 country code and formatting", () => {
    expect(maskPhone("+91 98765 43212")).toBe("98xxxxxx12");
    expect(maskPhone("919876543212")).toBe("98xxxxxx12");
    expect(maskPhone("+91-98765-43212")).toBe("98xxxxxx12");
    expect(maskPhone("09876543212")).toBe("98xxxxxx12");
  });
  it("short input is fully masked; 5 digits keeps 2+2", () => {
    expect(maskPhone("1234")).toBe("xxxx");
    expect(maskPhone("12")).toBe("xx");
    expect(maskPhone("12345")).toBe("12x45");
  });
  it("null / empty / no digits → null", () => {
    expect(maskPhone(null)).toBeNull();
    expect(maskPhone(undefined)).toBeNull();
    expect(maskPhone("")).toBeNull();
    expect(maskPhone("abc")).toBeNull();
  });
  it("never returns the middle digits", () => {
    const m = maskPhone("9876543212")!;
    expect(m).not.toContain("765432");
    expect(m).toHaveLength(10);
  });
});
