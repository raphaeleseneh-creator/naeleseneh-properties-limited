import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authEmail from "@convex-dev/auth/components/email/convex.config.js";
import authGoogle from "@convex-dev/auth/components/google/convex.config.js";
import resend from "@convex-dev/resend/convex.config.js";

const app = defineApp({
  env: {
    RESEND_API_KEY: v.optional(v.string()),
    SENDER_EMAIL: v.optional(v.string()),
    SENDER_NAME: v.optional(v.string()),
    NOTIFY_TO_EMAIL: v.optional(v.string()),
    SITE_URL: v.optional(v.string()),
    BOOTSTRAP_ADMIN_EMAIL: v.optional(v.string()),
    // Google sign-in. Use "not-configured" until the real values are available.
    AUTH_GOOGLE_CLIENT_ID: v.string(),
    AUTH_GOOGLE_CLIENT_SECRET: v.string(),
    // Optional: send account emails through Gmail instead of Resend.
    GMAIL_USER: v.optional(v.string()),
    GMAIL_APP_PASSWORD: v.optional(v.string()),
  },
});

app.use(auth);
app.use(authPassword);
app.use(authEmail);
app.use(authGoogle, {
  httpPrefix: "/oauth/google",
  env: {
    CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET,
  },
});
app.use(resend);

export default app;
