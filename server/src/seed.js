import bcrypt from "bcryptjs";
import { pool, SCHEMA } from "./db.js";
import { SLOTS } from "./validation.js";

await pool.query(SCHEMA);
const email = "demo@sweety.local";
const hash = await bcrypt.hash("demo1234", 10);
const { rows } = await pool.query(
  `INSERT INTO users (name,email,password_hash) VALUES ('Demo User',$1,$2)
   ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash RETURNING id`,
  [email, hash]
);
const userId = rows[0].id;
// Seed today, yesterday, and two days last month so all 3 reports have data.
const days = [0, 1];
for (const offset of days) {
  const d = new Date(); d.setDate(d.getDate() - offset);
  const date = d.toISOString().slice(0, 10);
  const values = [98, 142, 128, 155];
  for (let i = 0; i < 4; i++)
    await pool.query(
      `INSERT INTO readings (user_id,date,slot,value) VALUES ($1,$2,$3,$4)
       ON CONFLICT (user_id,date,slot) DO UPDATE SET value=EXCLUDED.value`,
      [userId, date, SLOTS[i], values[i] + offset * 5]
    );
}
const prev = new Date(); prev.setMonth(prev.getMonth() - 1, 15);
await pool.query(
  `INSERT INTO readings (user_id,date,slot,value) VALUES ($1,$2,'Morning fasting',101),($1,$2,'After dinner',149)
   ON CONFLICT (user_id,date,slot) DO UPDATE SET value=EXCLUDED.value`,
  [userId, prev.toISOString().slice(0, 10)]
);
console.log(`Seeded demo user: ${email} / demo1234`);
await pool.end();
