import { createApp } from "./app.js";
import { pool } from "./db.js";
import { startReminderScheduler } from "./reminderScheduler.js";
const port = process.env.PORT || 4000;
createApp(pool).listen(port, () => {
  console.log(`Sweety API on http://localhost:${port}`);
  startReminderScheduler(pool);
});
