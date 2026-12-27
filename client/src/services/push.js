import { initializeApp, getApps } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
};

const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || "";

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
  const fcmToken = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });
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
