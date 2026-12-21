/** Aşama 5: çoklu dil. Varsayılan tr; eksik anahtar → en → tr. Çeviriler yapay zekâ üretimidir: anadil denetimi gerekir (docs/ASAMA5_DUNYA.md). */
export type Loc = "tr" | "en" | "de" | "ar" | "fr" | "es" | "ru" | "zh" | "ja";
export const LOCALES: { id: Loc; name: string; rtl?: boolean }[] = [
  { id: "tr", name: "Türkçe" }, { id: "en", name: "English" }, { id: "de", name: "Deutsch" }, { id: "ar", name: "العربية", rtl: true }, { id: "fr", name: "Français" },
  { id: "es", name: "Español" }, { id: "ru", name: "Русский" }, { id: "zh", name: "简体中文" }, { id: "ja", name: "日本語" },
];
const KEYS = ["home", "work", "map", "tasks", "community", "companies", "staff", "ranking", "clan", "chat", "cash", "networth", "day", "settings", "language", "skip", "next", "start", "step",
  "tut1t", "tut1d", "tut2t", "tut2d", "tut3t", "tut3d", "tut4t", "tut4d", "tut5t", "tut5d", "tut6t", "tut6d", "world", "country", "cities", "locked", "entry", "virtual", "turkey", "profile"] as const;
export type K = (typeof KEYS)[number];
type Dict = Record<K, string>;
const row = (...v: string[]) => Object.fromEntries(KEYS.map((k, i) => [k, v[i]])) as Dict;
const D: Record<Loc, Dict> = {
  tr: row("Ana ekran", "İşletmeler", "Harita", "Görevler", "Topluluk", "Şirketlerim", "Personel", "Sıralama", "Klan", "Sohbet", "KASA", "NET SERVET", "Gün", "Ayarlar", "Dil", "Atla", "İleri", "Başla", "Adım",
    "Hoş geldin patron!", "Küçük bir işletmeyle başlayıp holdingini büyüteceksin. Oyundaki para tamamen sanaldır.", "İlk işletmeni kur", "Harita sekmesinden bir şehir seç, sektör ve işletme kur. Ucuz sektörler iyi başlangıçtır.", "Personel al", "Personel bölümünden minimum kadroyu tamamla. Kadro eksikse gelir düşer.", "Gelir ve gider", "İşletme detayında ciro, maaş, kira, vergi ve net kâr ayrı görünür.", "Görevler ve ödüller", "Günlük giriş ödülü ve görevler Görevler sekmesinde.", "Banka ve borsa", "Üstteki banka simgesinden mevduat ve kredi; kredi geri ödemelidir. Bol kazançlar!",
    "Dünya", "Ülke", "Şehirler", "Kilitli", "Giriş şartları", "Oyun içi sanal kur; gerçek değil", "Türkiye", "Profil"),
  en: row("Home", "Businesses", "Map", "Tasks", "Community", "My companies", "Staff", "Ranking", "Clan", "Chat", "CASH", "NET WORTH", "Day", "Settings", "Language", "Skip", "Next", "Start", "Step",
    "Welcome, boss!", "Start with a small business and grow your holding. All money in the game is virtual.", "Open your first business", "Pick a city on the Map tab, then a sector. Cheap sectors make a good start.", "Hire staff", "Fill the minimum crew in the Staff section. Missing staff lowers income.", "Revenue and costs", "Business details show revenue, wages, rent, tax and net profit separately.", "Tasks and rewards", "Daily login reward and quests are in the Tasks tab.", "Bank and stocks", "Use the bank icon for deposits and loans; loans must be repaid. Good luck!",
    "World", "Country", "Cities", "Locked", "Entry requirements", "In-game virtual rate; not real", "Türkiye", "Profile"),
  de: row("Start", "Unternehmen", "Karte", "Aufgaben", "Community", "Meine Firmen", "Personal", "Rangliste", "Clan", "Chat", "KASSE", "VERMÖGEN", "Tag", "Einstellungen", "Sprache", "Überspringen", "Weiter", "Los", "Schritt",
    "Willkommen, Chef!", "Starte klein und baue dein Imperium auf. Alles Geld im Spiel ist virtuell.", "Erstes Unternehmen gründen", "Wähle auf der Karte eine Stadt und eine Branche. Günstige Branchen eignen sich zum Start.", "Personal einstellen", "Besetze im Bereich Personal die Mindestbesatzung. Fehlendes Personal senkt den Umsatz.", "Einnahmen und Kosten", "Die Details zeigen Umsatz, Löhne, Miete, Steuern und Gewinn getrennt.", "Aufgaben und Belohnungen", "Tägliche Belohnung und Quests findest du im Reiter Aufgaben.", "Bank und Börse", "Über das Bank-Symbol erreichst du Einlagen und Kredite; Kredite müssen zurückgezahlt werden. Viel Erfolg!",
    "Welt", "Land", "Städte", "Gesperrt", "Voraussetzungen", "Virtueller Spielkurs; nicht real", "Türkei", "Profil"),
  ar: row("الرئيسية", "الأعمال", "الخريطة", "المهام", "المجتمع", "شركاتي", "الموظفون", "الترتيب", "العشيرة", "الدردشة", "النقد", "صافي الثروة", "اليوم", "الإعدادات", "اللغة", "تخطي", "التالي", "ابدأ", "الخطوة",
    "مرحباً أيها الزعيم!", "ابدأ بعمل صغير وطوّر شركتك القابضة. كل الأموال في اللعبة افتراضية.", "أنشئ أول عمل", "اختر مدينة من الخريطة ثم قطاعاً. القطاعات الرخيصة بداية جيدة.", "وظّف موظفين", "أكمل الحد الأدنى للطاقم في قسم الموظفين. النقص يقلل الدخل.", "الإيرادات والتكاليف", "تعرض التفاصيل الإيرادات والأجور والإيجار والضريبة وصافي الربح بشكل منفصل.", "المهام والمكافآت", "مكافأة الدخول اليومية والمهام في تبويب المهام.", "البنك والبورصة", "من أيقونة البنك يمكنك الإيداع والاقتراض؛ يجب سداد القروض. بالتوفيق!",
    "العالم", "الدولة", "المدن", "مقفل", "شروط الدخول", "سعر افتراضي داخل اللعبة وليس حقيقياً", "تركيا", "الملف"),
  fr: row("Accueil", "Entreprises", "Carte", "Tâches", "Communauté", "Mes sociétés", "Personnel", "Classement", "Clan", "Chat", "CAISSE", "PATRIMOINE", "Jour", "Paramètres", "Langue", "Passer", "Suivant", "Commencer", "Étape",
    "Bienvenue, patron !", "Commence petit et développe ton groupe. Tout l'argent du jeu est virtuel.", "Ouvre ta première entreprise", "Choisis une ville sur la carte, puis un secteur. Les secteurs bon marché sont idéaux au départ.", "Recruter du personnel", "Complète l'effectif minimum dans Personnel. Un effectif incomplet réduit les revenus.", "Revenus et coûts", "Le détail montre chiffre d'affaires, salaires, loyer, taxes et bénéfice net séparément.", "Tâches et récompenses", "La récompense quotidienne et les quêtes sont dans l'onglet Tâches.", "Banque et bourse", "L'icône banque donne accès aux dépôts et prêts ; les prêts se remboursent. Bonne chance !",
    "Monde", "Pays", "Villes", "Verrouillé", "Conditions d'entrée", "Taux virtuel du jeu ; pas réel", "Turquie", "Profil"),
  es: row("Inicio", "Negocios", "Mapa", "Tareas", "Comunidad", "Mis empresas", "Personal", "Clasificación", "Clan", "Chat", "CAJA", "PATRIMONIO", "Día", "Ajustes", "Idioma", "Omitir", "Siguiente", "Empezar", "Paso",
    "¡Bienvenido, jefe!", "Empieza con un negocio pequeño y haz crecer tu holding. Todo el dinero del juego es virtual.", "Abre tu primer negocio", "Elige una ciudad en el mapa y luego un sector. Los sectores baratos son buen comienzo.", "Contrata personal", "Completa la plantilla mínima en Personal. Si falta personal, bajan los ingresos.", "Ingresos y costes", "El detalle muestra ingresos, salarios, alquiler, impuestos y beneficio neto por separado.", "Tareas y recompensas", "La recompensa diaria y las misiones están en Tareas.", "Banco y bolsa", "Con el icono del banco accedes a depósitos y préstamos; los préstamos se devuelven. ¡Suerte!",
    "Mundo", "País", "Ciudades", "Bloqueado", "Requisitos de entrada", "Tasa virtual del juego; no real", "Turquía", "Perfil"),
  ru: row("Главная", "Бизнес", "Карта", "Задания", "Сообщество", "Мои компании", "Персонал", "Рейтинг", "Клан", "Чат", "КАССА", "КАПИТАЛ", "День", "Настройки", "Язык", "Пропустить", "Далее", "Начать", "Шаг",
    "Добро пожаловать, босс!", "Начни с малого бизнеса и развивай холдинг. Все деньги в игре виртуальные.", "Открой первый бизнес", "Выбери город на карте, затем отрасль. Дешёвые отрасли — хороший старт.", "Наймите персонал", "Наберите минимальный штат в разделе Персонал. Нехватка людей снижает доход.", "Доходы и расходы", "В деталях отдельно видны выручка, зарплаты, аренда, налоги и чистая прибыль.", "Задания и награды", "Ежедневная награда и задания находятся во вкладке Задания.", "Банк и биржа", "Значок банка открывает вклады и кредиты; кредиты нужно возвращать. Удачи!",
    "Мир", "Страна", "Города", "Закрыто", "Условия входа", "Виртуальный курс игры; не реальный", "Турция", "Профиль"),
  zh: row("主页", "企业", "地图", "任务", "社区", "我的公司", "员工", "排行榜", "家族", "聊天", "现金", "净资产", "天", "设置", "语言", "跳过", "下一步", "开始", "步骤",
    "欢迎，老板！", "从小生意起步，壮大你的控股集团。游戏中的钱都是虚拟的。", "开设第一家企业", "在地图页选择城市，再选行业。低成本行业适合起步。", "招聘员工", "在员工页补齐最低人数。人手不足会降低收入。", "收入与成本", "详情页分别显示营收、工资、租金、税费和净利润。", "任务与奖励", "每日登录奖励和任务在任务页。", "银行与股市", "点击银行图标可存款和贷款；贷款需要偿还。祝你好运！",
    "世界", "国家", "城市", "未解锁", "进入条件", "游戏内虚拟汇率，非真实", "土耳其", "个人"),
  ja: row("ホーム", "事業", "地図", "ミッション", "コミュニティ", "自社一覧", "従業員", "ランキング", "クラン", "チャット", "現金", "純資産", "日", "設定", "言語", "スキップ", "次へ", "開始", "ステップ",
    "ようこそ、社長！", "小さな事業から始めてグループを育てましょう。ゲーム内のお金はすべて仮想です。", "最初の事業を始める", "地図で都市を選び、業種を選びます。低コストの業種が始めやすいです。", "従業員を雇う", "従業員画面で最低人数を満たしましょう。不足すると収入が下がります。", "収入と費用", "詳細に売上・給与・家賃・税金・純利益が別々に表示されます。", "ミッションと報酬", "毎日のログイン報酬とミッションはミッション画面にあります。", "銀行と株式", "銀行アイコンから預金と融資ができます。融資は返済が必要です。頑張って！",
    "世界", "国", "都市", "ロック中", "参入条件", "ゲーム内の仮想レート。実際のものではありません", "トルコ", "プロフィール"),
};
const KEY = "patronlar-locale-v1";
export const isLoc = (x: unknown): x is Loc => LOCALES.some((l) => l.id === x);
export function suggest(nav: string | undefined): Loc { const p = (nav ?? "tr").slice(0, 2).toLowerCase(); return isLoc(p) ? p : "tr"; }
let cur: Loc = "tr";
const subs = new Set<() => void>();
export function initLocale(): Loc {
  let v: string | null = null; try { v = localStorage.getItem(KEY); } catch { /* yok say */ }
  cur = isLoc(v) ? v : suggest(typeof navigator !== "undefined" ? navigator.language : "tr"); apply(); return cur;
}
function apply() { if (typeof document !== "undefined") { document.documentElement.lang = cur; document.documentElement.dir = LOCALES.find((l) => l.id === cur)?.rtl ? "rtl" : "ltr"; } }
export function setLocale(l: Loc) { cur = l; try { localStorage.setItem(KEY, l); } catch { /* yok say */ } apply(); subs.forEach((f) => f()); }
export const getLocale = () => cur;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Çeviri: seçili dil → en → tr. */
export const t = (k: K, loc: Loc = cur): string => D[loc]?.[k] || D.en[k] || D.tr[k] || k;
export const DICT = D; export const ALL_KEYS = KEYS;
