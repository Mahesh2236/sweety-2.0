import { initializeApp, getApps } from "firebase/app";
import { deleteInstallations, getInstallations } from "firebase/installations";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || "").trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "").trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || "").trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "").trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "").trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || "").trim(),
};

const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || "").trim();

export function isWebPushConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.messagingSenderId &&
      firebaseConfig.appId &&
      vapidKey
  );
}

function getOrInitApp() {
  return getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
}

async function resetStalePushState(app, registration) {
  try {
    const existingSub = await registration.pushManager.getSubscription();
    if (existingSub) await existingSub.unsubscribe();
  } catch {
    // Ignore unsubscribe errors and continue with fresh installation
  }
  try {
    await deleteInstallations(getInstallations(app));
  } catch {
    // Ignore missing installation record
  }
  try {
    if (typeof indexedDB !== "undefined") {
      indexedDB.deleteDatabase("firebase-installations-database");
      indexedDB.deleteDatabase("firebase-messaging-database");
    }
  } catch {
    // Best-effort cleanup
  }
}

export async function registerBrowserPushToken() {
  if (!isWebPushConfigured()) {
    throw new Error(
      "Firebase Web Push env vars are missing in client/.env (see client/.env.example)."
    );
  }
  const supported = await isSupported().catch(() => false);
  if (!supported || !("Notification" in window) || !("serviceWorker" in navigator)) {
    throw new Error("Push notifications are not supported in this browser.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was denied in your browser.");
  }

  const swParams = new URLSearchParams(firebaseConfig).toString();
  const registration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${swParams}`,
    { updateViaCache: "none" }
  );
  await registration.update().catch(() => {});
  await navigator.serviceWorker.ready;

  const app = getOrInitApp();
  const messaging = getMessaging(app);
  let fcmToken;
  try {
    fcmToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
  } catch (err) {
    const msg = String(err?.message || err);
    if (
      msg.includes("token-subscribe-failed") ||
      msg.includes("token-update-failed") ||
      msg.includes("OAuth 2")
    ) {
      // Stale Firebase Installations / Push subscription from an earlier deploy: reset once and retry.
      await resetStalePushState(app, registration);
      fcmToken = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      });
    } else {
      throw err;
    }
  }
  if (!fcmToken) {
    throw new Error("Could not obtain a push notification token from Firebase.");
  }
  return fcmToken;
}

export async function listenForegroundMessages(handler) {
  if (!isWebPushConfigured()) return () => {};
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};
  const app = getOrInitApp();
  const messaging = getMessaging(app);
  return onMessage(messaging, handler);
}
