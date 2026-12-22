/**
 * 20 aşama / Aşama 19.2: görsel katalog. Dosya yolları DOĞRUDAN 03_KATALOG manifestinden (docs/assets20/asset_manifest.json) türetilir; tahmin yoktur.
 * Araç (40) ve ev (10) estate.ts'te, kurye (5) delivery.ts'te; bu dosya kiralık mekân (8), üretim/lojistik (8) ve ekipman (8) görsellerini kapsar. Toplam doğrulanmış: 79.
 * Dosyalar şeffaf PNG (256 renk altı kuantize, ≤360 px) — orijinal tam çözünürlük dosyalar pakette kalır, APK'ya girmez.
 */
export interface Asset { id: string; dir: "premises" | "production" | "equipment"; name: string; level: number }
export const ASSETS: Asset[] = [
  { id: "PREMISE_01", dir: "premises", name: "Kucuk Dukkan", level: 1 },
  { id: "PREMISE_02", dir: "premises", name: "Genis Modern Dukkan", level: 2 },
  { id: "PREMISE_03", dir: "premises", name: "Iki Katli Ticari Bina", level: 3 },
  { id: "PREMISE_04", dir: "premises", name: "Is Merkezi", level: 4 },
  { id: "PREMISE_05", dir: "premises", name: "Premium Ticaret Merkezi", level: 5 },
  { id: "PREMISE_06", dir: "premises", name: "Luks Plaza", level: 6 },
  { id: "PREMISE_07", dir: "premises", name: "Ikiz Prestij Kule", level: 7 },
  { id: "PREMISE_08", dir: "premises", name: "Holding Merkezi", level: 8 },
  { id: "PROD_01", dir: "production", name: "Atolye", level: 1 },
  { id: "PROD_02", dir: "production", name: "Orta Fabrika", level: 2 },
  { id: "PROD_03", dir: "production", name: "Buyuk Fabrika", level: 3 },
  { id: "PROD_04", dir: "production", name: "Mega Fabrika", level: 4 },
  { id: "PROD_05", dir: "production", name: "Kompakt Depo", level: 0 },
  { id: "PROD_06", dir: "production", name: "Lojistik Merkezi", level: 0 },
  { id: "PROD_07", dir: "production", name: "Sogutuculu Van", level: 0 },
  { id: "PROD_08", dir: "production", name: "Lojistik Kamyonu", level: 0 },
  { id: "EQUIP_01", dir: "equipment", name: "Endustriyel Firin", level: 0 },
  { id: "EQUIP_02", dir: "equipment", name: "Endustriyel Buzdolabi", level: 0 },
  { id: "EQUIP_03", dir: "equipment", name: "Ocak Davlumbaz", level: 0 },
  { id: "EQUIP_04", dir: "equipment", name: "Endustriyel Bulasik", level: 0 },
  { id: "EQUIP_05", dir: "equipment", name: "Gida Mikseri", level: 0 },
  { id: "EQUIP_06", dir: "equipment", name: "POS Terminal", level: 0 },
  { id: "EQUIP_07", dir: "equipment", name: "Paketleme Makinesi", level: 0 },
  { id: "EQUIP_08", dir: "equipment", name: "Hammadde Paleti", level: 0 },
];
export const ASSET_MAP: Record<string, Asset> = Object.fromEntries(ASSETS.map((a) => [a.id, a]));
export const ASSET_VERSION = "v2-1";
export const assetSrc = (a: Asset) => `./assets/${a.dir}/${a.id.toLowerCase()}.png?v=${ASSET_VERSION}`;
export const assetAlt = (a: Asset) => `${a.name} — oyun içi ${a.dir === "premises" ? "kiralık mekân" : a.dir === "production" ? "üretim/lojistik tesisi" : "ekipman"} görseli (kurgusal)`;
/** Kiralık mekân kademesi (1–8) → görsel. */
export const premiseOf = (tier: number): Asset | undefined => ASSET_MAP[`PREMISE_0${Math.min(8, Math.max(1, Math.round(tier)))}`];
