import { describe, expect, it } from "vitest";
import * as E from "../src/engine/economy";
import { plan } from "../src/notify";

const P = { daily: true, loans: true, idle: true };
const T = new Date("2026-03-10T09:00:00").getTime();
describe("bildirim planı", () => {
  it("günlük: alınmadıysa bugün 20:00, alındıysa yarın 10:00; sunucu yoksa yok", () => {
    const s = E.newGame("T", T), a = plan(s, P, T, false).find((x) => x.id === 1)!, b = plan(s, P, T, true).find((x) => x.id === 1)!;
    expect(new Date(a.at).getHours()).toBe(20); expect(new Date(a.at).getDate()).toBe(10);
    expect(new Date(b.at).getDate()).toBe(11); expect(new Date(b.at).getHours()).toBe(10);
    expect(plan(s, P, T, null).some((x) => x.id === 1)).toBe(false);
  });
  it("kapalı tercihler planlanmaz; işletme yoksa geri dön hatırlatması yok; hepsi gelecekte", () => {
    const s = E.newGame("T", T); expect(plan(s, { daily: false, loans: false, idle: false }, T, false)).toEqual([]);
    expect(plan(s, P, T, true).some((x) => x.id === 2)).toBe(false);
    for (const x of plan(s, P, T, false)) expect(x.at).toBeGreaterThan(T);
  });
});
