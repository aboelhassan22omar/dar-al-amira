import { describe, expect, it } from "vitest";
import { colorPreferenceRank, isLoudColor, sortByColorPreference, sortPhotosByColorPreference } from "./colors";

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
