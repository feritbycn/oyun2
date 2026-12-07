import { pgDb, migrate } from "./db.js";
import { config } from "./config.js";

const db = pgDb(config.databaseUrl);
const applied = await migrate(db);
console.log(applied.length ? `Uygulandı: ${applied.join(", ")}` : "Şema güncel.");
await db.close();
