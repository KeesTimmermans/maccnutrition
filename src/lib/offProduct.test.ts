import { describe, it, expect } from "vitest";
import { saltFromSodium, toProductScoreData } from "../../supabase/functions/_shared/offProduct";

describe("salt from sodium", () => {
  it("converts sodium grams to salt grams (x 2.5)", () => {
    expect(saltFromSodium(0.4)).toBe(1);
    expect(saltFromSodium(null)).toBeNull();
  });

  it("uses salt when present and sodium only when salt is missing", () => {
    expect(toProductScoreData({ code: "1", nutriments: { salt_100g: 1.2, sodium_100g: 0.4 } }).nutriments.salt_100g).toBe(1.2);
    expect(toProductScoreData({ code: "1", nutriments: { sodium_100g: 0.4 } }).nutriments.salt_100g).toBe(1);
    expect(toProductScoreData({ code: "1", nutriments: {} }).nutriments.salt_100g).toBeNull();
  });
});
