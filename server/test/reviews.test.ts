import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/game";
describe("Aşama 10/20: yorum yazma/silme/satın alma komutu yoktur", () => {
  it("beyaz listede yorum/puan değiştiren komut bulunmaz", () => {
    expect(Object.keys(COMMANDS).filter((k) => /review|yorum|rating|puan/i.test(k))).toEqual([]);
  });
});
