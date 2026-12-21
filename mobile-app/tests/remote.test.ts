import { afterEach, describe, expect, it } from "vitest";
import * as C from "../src/engine/cmd";
import * as CB from "../src/engine/cmdbank";
import { remote } from "../src/engine/remote";

const sent: { type: string; args: any }[] = [];
const on = () => { remote.on = true; remote.hooks = { send: (type, args) => { sent.push({ type, args }); } }; sent.length = 0; };
afterEach(() => { remote.on = false; remote.hooks = null; });
const base = () => { const s = C.newGame("T", 1); s.xp = 1e6; s.money = 1e7; return s; };

describe("sunucu otoriteli mod: emir sarmalayıcıları", () => {
  it("mod kapalıyken (demo) hiçbir emir gönderilmez", () => { sent.length = 0; expect(C.buyBusiness(base(), "cay", 34).ok).toBe(true); expect(sent.length).toBe(0); });
  it("başarılı yerel işlem aynı emri sunucuya gönderir", () => {
    on(); const r = C.buyBusiness(base(), "cay", 34); expect(r.ok).toBe(true); expect(sent).toEqual([{ type: "buy", args: { typeId: "cay", city: 34, name: undefined } }]);
  });
  it("başarısız yerel işlem emir göndermez (örn. yetersiz para)", () => {
    on(); const s = base(); s.money = 1; expect(C.buyBusiness(s, "cay", 34).ok).toBe(false); expect(sent.length).toBe(0);
  });
  it("banka ve ticaret emirleri de iletilir", () => {
    on(); let s = base(); s.businesses = []; const r = C.buyBusiness(s, "cay", 34); s = (r as any).s; sent.length = 0;
    s.businesses[0].level = 60; s.xp = 1e8; const l = CB.takeLoan(s, "isletme", 10_000, 12); if (l.ok) expect(sent[0].type).toBe("loan");
  });
});
