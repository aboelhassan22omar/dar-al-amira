/**
 * The shared Egyptian-mobile helper (@amira/validation/phone), tested here because this package has
 * vitest. The storefront and the admin build every wa.me link with it.
 */
import { describe, expect, it } from "vitest";
import { egyptianPhone } from "@amira/validation";
import { localEgyptianMobile, normalizeEgyptianMobile, whatsappUrl } from "@amira/validation/phone";

describe("normalizeEgyptianMobile", () => {
  it.each([
    ["01027106957", "201027106957"],
    ["1027106957", "201027106957"],
    ["+201027106957", "201027106957"],
    ["00201027106957", "201027106957"],
    ["201027106957", "201027106957"],
    ["+20 01027106957", "201027106957"],
    ["010 2710 6957", "201027106957"],
    ["010-2710-6957", "201027106957"],
    ["+20 102 710 6957", "201027106957"],
    ["٠١٠٢٧١٠٦٩٥٧", "201027106957"],
    ["۰۱۲۲۷۱۰۶۹۵۷", "201227106957"],
    [" 01127106957 ", "201127106957"],
    ["01527106957", "201527106957"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeEgyptianMobile(input)).toBe(expected);
  });

  it.each(["", "0102710695", "010271069571", "01327106957", "0227106957", "+966501234567", "abc", null, undefined])(
    "refuses %s",
    (input) => {
      expect(normalizeEgyptianMobile(input)).toBeNull();
    },
  );
});

describe("whatsappUrl", () => {
  it("builds a wa.me link with the international digits", () => {
    expect(whatsappUrl("01027106957")).toBe("https://wa.me/201027106957");
  });

  it("pre-fills an encoded message", () => {
    expect(whatsappUrl("01027106957", "طلب رقم MA-1 & شكرًا")).toBe(
      `https://wa.me/201027106957?text=${encodeURIComponent("طلب رقم MA-1 & شكرًا")}`,
    );
  });

  it("gives no link for a number that is not a mobile", () => {
    expect(whatsappUrl("01000")).toBeNull();
    expect(whatsappUrl("")).toBeNull();
  });
});

describe("localEgyptianMobile", () => {
  it("shows the number the Egyptian way", () => {
    expect(localEgyptianMobile("+201027106957")).toBe("01027106957");
    expect(localEgyptianMobile("not a phone")).toBe("not a phone");
  });
});

describe("egyptianPhone (checkout, accounts)", () => {
  it("accepts the Egyptian way, Arabic digits and spaces, without +20", () => {
    expect(egyptianPhone.parse("01027106957")).toBe("01027106957");
    expect(egyptianPhone.parse("٠١٠ ٢٧١٠ ٦٩٥٧")).toBe("01027106957");
    expect(egyptianPhone.parse("010-2710-6957")).toBe("01027106957");
    expect(egyptianPhone.parse("+201027106957")).toBe("+201027106957");
  });

  it("refuses what is not an Egyptian mobile", () => {
    expect(egyptianPhone.safeParse("0227106957").success).toBe(false);
  });
});
