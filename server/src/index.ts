import { buildApp } from "./app.js";
import { pgDb, migrate } from "./db.js";
import { config } from "./config.js";

const db = pgDb(config.databaseUrl);
await migrate(db);
const app = await buildApp({ db, jwtSecret: config.jwtSecret, adminPassword: config.adminPassword, logger: true });
await app.listen({ port: config.port, host: "0.0.0.0" });
