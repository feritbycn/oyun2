import { getLocale, type Loc } from "./i18n";
/** Aşama 8: ev/araç/garaj/finans ekranı çevirileri. Yapay zekâ üretimidir; anadil denetimi gerekir. Eksik anahtar → en → tr. */
const K = ["title", "mine", "homes", "cars", "garage", "buy", "sell", "upgrade", "monthly", "yearly", "debt", "finance", "notifications", "favorite", "confirm", "cancel", "sellable", "waitSale"] as const;
export type EK = (typeof K)[number];
const r = (...v: string[]) => Object.fromEntries(K.map((k, i) => [k, v[i]])) as Record<EK, string>;
const D: Record<Loc, Record<EK, string>> = {
  tr: r("Evler & Araçlar", "Garajım/Evlerim", "Evler", "Araçlar", "Garaj", "Satın al", "Sat", "Yükselt", "Aylık", "Yıllık", "Borç", "Finans", "Bildirimler", "Favori", "Onayla", "Vazgeç", "Satılabilir", "Satış için bekleme"),
  en: r("Homes & Cars", "My garage/homes", "Homes", "Cars", "Garage", "Buy", "Sell", "Upgrade", "Monthly", "Yearly", "Debt", "Finance", "Notifications", "Favorite", "Confirm", "Cancel", "Can be sold", "Wait before sale"),
  de: r("Häuser & Autos", "Meine Garage/Häuser", "Häuser", "Autos", "Garage", "Kaufen", "Verkaufen", "Aufwerten", "Monatlich", "Jährlich", "Schulden", "Finanzen", "Mitteilungen", "Favorit", "Bestätigen", "Abbrechen", "Verkäuflich", "Wartezeit bis Verkauf"),
  ar: r("المنازل والسيارات", "مرآبي/منازلي", "المنازل", "السيارات", "المرآب", "شراء", "بيع", "ترقية", "شهرياً", "سنوياً", "دين", "المالية", "الإشعارات", "المفضلة", "تأكيد", "إلغاء", "قابل للبيع", "الانتظار قبل البيع"),
  fr: r("Maisons & Voitures", "Mon garage/mes maisons", "Maisons", "Voitures", "Garage", "Acheter", "Vendre", "Améliorer", "Mensuel", "Annuel", "Dette", "Finances", "Notifications", "Favori", "Confirmer", "Annuler", "Vendable", "Attente avant vente"),
  es: r("Casas y Coches", "Mi garaje/casas", "Casas", "Coches", "Garaje", "Comprar", "Vender", "Mejorar", "Mensual", "Anual", "Deuda", "Finanzas", "Notificaciones", "Favorito", "Confirmar", "Cancelar", "Vendible", "Espera para vender"),
  ru: r("Дома и авто", "Мой гараж/дома", "Дома", "Авто", "Гараж", "Купить", "Продать", "Улучшить", "В месяц", "В год", "Долг", "Финансы", "Уведомления", "Избранное", "Подтвердить", "Отмена", "Можно продать", "Ожидание перед продажей"),
  zh: r("房产与汽车", "我的车库/房产", "房产", "汽车", "车库", "购买", "出售", "升级", "每月", "每年", "债务", "财务", "通知", "收藏", "确认", "取消", "可出售", "出售前等待"),
  ja: r("住宅と車", "マイガレージ/住宅", "住宅", "車", "ガレージ", "購入", "売却", "アップグレード", "毎月", "毎年", "負債", "財務", "通知", "お気に入り", "確認", "キャンセル", "売却可能", "売却までの待機"),
};
export const tx = (k: EK, loc: Loc = getLocale()): string => D[loc]?.[k] || D.en[k] || D.tr[k] || k;
export const EST_DICT = D, EST_KEYS = K;
