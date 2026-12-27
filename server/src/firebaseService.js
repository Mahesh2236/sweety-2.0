import fs from "node:fs";
import path from "node:path";
import admin from "firebase-admin";

let initialized = false;
let messagingInstance = null;

function loadCredential() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      return JSON.parse(rawJson);
    } catch (err) {
      console.error("Invalid FIREBASE_SERVICE_ACCOUNT_JSON:", err.message);
      return null;
    }
  }
  const credPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim();
  if (credPath) {
    const resolved = path.resolve(credPath);
    if (!fs.existsSync(resolved)) {
      console.error("FIREBASE_SERVICE_ACCOUNT_PATH file not found:", resolved);
      return null;
    }
    try {
      return JSON.parse(fs.readFileSync(resolved, "utf8"));
    } catch (err) {
      console.error("Failed reading Firebase service account file:", err.message);
      return null;
    }
  }
  return null;
}

export function getFirebaseMessaging() {
  if (initialized) return messagingInstance;
  initialized = true;
  const serviceAccount = loadCredential();
  if (!serviceAccount) return null;

  try {
    const app = admin.apps.length
      ? admin.app()
      : admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    messagingInstance = admin.messaging(app);
    return messagingInstance;
  } catch (err) {
    console.error("Firebase Admin initialization failed:", err.message);
    return null;
  }
}

export function isFirebaseConfigured() {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim()
  );
}

/**
 * Sends a privacy-safe reminder push notification.
 * IMPORTANT: Never includes glucose values or personal health data on lock screens.
 */
export async function sendReminderPush({ tokens, slot, messaging = undefined }) {
  if (!tokens?.length) return { sent: 0, invalidTokens: [], status: "no_tokens" };
  const client = messaging !== undefined ? messaging : getFirebaseMessaging();
  if (!client) return { sent: 0, invalidTokens: [], status: "firebase_not_configured" };

  const title = "Sweety Reminder";
  const body = slot === "scheduled"
    ? "Test notification — your Sweety reminders are working!"
    : `Time to log your ${slot} reading.`;

  const message = {
    tokens,
    notification: { title, body },
    webpush: {
      headers: { Urgency: "high" },
      notification: {
        title,
        body,
        requireInteraction: true,
      },
      fcmOptions: {
        link: "/",
      },
    },
    data: {
      type: "reading_reminder",
      slot,
    },
  };

  try {
    const res = await client.sendEachForMulticast(message);
    const invalidTokens = [];
    res.responses.forEach((r, idx) => {
      const code = r.error?.code;
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        invalidTokens.push(tokens[idx]);
      }
    });
    return {
      sent: res.successCount,
      failed: res.failureCount,
      invalidTokens,
      status: res.successCount > 0 ? "sent" : "failed",
    };
  } catch (err) {
    console.error("FCM send error:", err.message || err);
    return { sent: 0, invalidTokens: [], status: "error" };
  }
}
