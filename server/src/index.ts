import { buildApp } from "./app.js";
import { pgDb, migrate } from "./db.js";
import { config } from "./config.js";

const db = pgDb(config.databaseUrl);
await migrate(db);
const app = await buildApp({ db, jwtSecret: config.jwtSecret, adminPassword: config.adminPassword, logger: true });
await app.listen({ port: config.port, host: "0.0.0.0" });
// Haftalık sıralama: saatlik kapanış denetimi (çoklu örnekte güvenli: hafta tek sefer kapanır, ödeme kimlik anahtarlıdır).
import { closeDueWeeks } from "./weekly.js";
import { sweepContracts } from "./pcontract.js";
import { sweepSales } from "./bizsale.js";
import { leased } from "./fin.js";
import { sweepLeases } from "./leasing.js";
import { scanEvents } from "./notify.js";
import { flushPush } from "./fcm.js";
import { sweepGuarantees } from "./guarantee.js";
/** Çok örnekli çalışmada her zamanlanmış iş yalnız kirayı alan örnekte koşar; çöken örneğin kirası dolunca devralınır. */
const job = (name: string, every: number, fn: (now: number) => Promise<unknown>) => setInterval(() => { leased(db, name, every * 2, Date.now(), async () => { await fn(Date.now()); }).catch((e) => app.log.error(e)); }, every).unref();
job("sweepGuarantees", 600_000, (n) => sweepGuarantees(db, n));
job("sweepLeases", 600_000, (n) => sweepLeases(db, n));
job("scanEvents", 900_000, (n) => scanEvents(db, n));
job("flushPush", 60_000, () => flushPush(db));
job("sweepSales", 600_000, (n) => sweepSales(db, n));
job("sweepContracts", 600_000, (n) => sweepContracts(db, n));
job("closeDueWeeks", 3600_000, (n) => closeDueWeeks(db, n));
import { cwTick } from "./clanwar.js";
job("cwTick", 600_000, (n) => cwTick(db, n));
