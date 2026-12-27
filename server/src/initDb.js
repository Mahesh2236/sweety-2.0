import { pool, SCHEMA } from "./db.js";
await pool.query(SCHEMA);
console.log("Tables ready.");
await pool.end();
