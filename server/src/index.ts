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
setInterval(() => { sweepSales(db, Date.now()).catch((e) => app.log.error(e)); }, 600_000).unref();
setInterval(() => { sweepContracts(db, Date.now()).catch((e) => app.log.error(e)); }, 600_000).unref();
setInterval(() => { closeDueWeeks(db, Date.now()).catch((e) => app.log.error(e)); }, 3600_000).unref();
import { cwTick } from "./clanwar.js";
setInterval(() => { cwTick(db, Date.now()).catch((e) => app.log.error(e)); }, 600_000).unref();
