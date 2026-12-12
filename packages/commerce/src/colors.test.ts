import { describe, expect, it } from "vitest";
import { COVER_COLOR_BY_SLUG, colorPreferenceRank, coverColorFor, isLoudColor, sortByColorPreference, sortPhotosByColorPreference } from "./colors";

describe("colour order (owner, 2026-12-12)", () => {
  it("puts calm colours first in the owner's order, unknown names next, loud colours last", () => {
    const names = ["نبيتي", "أبيض", "أسود", "لافندر", "بني", "بترولي", "كافيه", "زهري", "بيج"];
    expect(sortByColorPreference(names, (name) => name)).toEqual([
      "بني",
      "كافيه",
      "بيج",
      "أسود",
      "أبيض",
      "بترولي",
      "نبيتي",
      "لافندر",
      "زهري",
    ]);
  });

  it("reads names the same whatever the hamza or spacing", () => {
    expect(colorPreferenceRank("اسود")).toBe(colorPreferenceRank("أسود"));
    expect(colorPreferenceRank(" اوف  وايت ")).toBe(colorPreferenceRank("أوف وايت"));
    expect(isLoudColor("كشمير فاتح")).toBe(true);
    expect(isLoudColor("موف")).toBe(true);
    expect(isLoudColor("موف غامق")).toBe(false);
    expect(isLoudColor(null)).toBe(false);
  });

  it("orders photos by colour, keeping each colour's front and back together and a chart in place", () => {
    const photos = [
      { file: "chart", color: null },
      { file: "wine", color: "نبيتي" },
      { file: "wine-back", color: "نبيتي" },
      { file: "white", color: "أبيض" },
      { file: "brown", color: "بني" },
      { file: "brown-back", color: "بني" },
      { file: "white-back", color: "أبيض" },
    ];
    const sorted = sortPhotosByColorPreference(photos, (photo) =>
      photo.color ? { key: photo.color, nameAr: photo.color } : null,
    );
    expect(sorted.map((photo) => photo.file)).toEqual([
      "chart",
      "brown",
      "brown-back",
      "white",
      "white-back",
      "wine",
      "wine-back",
    ]);
  });
});

describe("cover colour per product", () => {
  it("opens each listed piece on its own calm colour, and ignores a colour the piece lacks", () => {
    const colors = ["بني", "كافيه", "كحلي", "نبيتي"].map((nameAr) => ({ nameAr }));
    expect(sortByColorPreference(colors, (c) => c.nameAr, coverColorFor("khimar-triangular-set"))[0]?.nameAr).toBe("كحلي");
    expect(sortByColorPreference(colors, (c) => c.nameAr, coverColorFor("khimar-french-mudarraj"))[0]?.nameAr).toBe("كافيه");
    expect(sortByColorPreference(colors, (c) => c.nameAr, coverColorFor("ninja-pinless-set"))[0]?.nameAr).toBe("بني");
    expect(sortByColorPreference(colors, (c) => c.nameAr, coverColorFor("unknown"))[0]?.nameAr).toBe("بني");
    const covers = Object.values(COVER_COLOR_BY_SLUG);
    expect(new Set(covers).size).toBe(covers.length);
  });
});
