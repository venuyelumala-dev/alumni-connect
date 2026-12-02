import { createApp } from "./app.js";
import { database } from "./db.js";
const pool = database();
await pool.query("SELECT 1");
const server = createApp(pool, {
  secret: process.env.JWT_SECRET,
  origin: process.env.FRONTEND_ORIGIN,
  trustProxy: process.env.TRUST_PROXY === "1",
}).listen(process.env.PORT || 3001, () =>
  console.log("Alumni Connect API is listening"),
);
process.once("SIGTERM", () => server.close(() => pool.end()));
