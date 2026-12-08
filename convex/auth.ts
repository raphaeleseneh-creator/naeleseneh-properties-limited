import { components, internal } from "./_generated/api";
import { env } from "./_generated/server";
import { setupEmailPassword } from "@convex-dev/auth/methods/email-password/server";
import { setupGoogle } from "@convex-dev/auth/methods/google/server";
import { setupConvexAuth } from "@convex-dev/auth/server";

const siteUrl = env.SITE_URL ?? "http://localhost:3000";

// Our mailer takes the same arguments as Resend's and can use Gmail instead. The
// explicit return type avoids a circular type between this file and the API.
function mailer(): typeof components.resend.lib.sendEmail {
  return internal.mailer.sendEmail as any;
}

export const auth = setupConvexAuth({ component: components.auth });

export const { signOut, refreshSession, isAuthenticated } = auth;

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
  component: components.authGoogle,
  allowedRedirectOrigins: [new URL(siteUrl).origin],
}).attachUserCallbacks({ createUser: internal.users.createGoogleUser, onSignIn: internal.roles.onSignIn });

export const {
  signUpWithEmailPassword,
  completeSignUpWithEmailPassword,
  signInWithEmailPassword,
  changePassword,
  startChangeEmail,
  completeChangeEmail,
  startPasswordRecovery,
  checkPasswordRecovery,
  completePasswordRecovery,
} = setupEmailPassword(auth, {
  component: components.authEmail,
  passwordComponent: components.authPassword,
  emailSender: {
    kind: "resend",
    sendEmail: mailer(),
    apiKey: env.RESEND_API_KEY ?? "",
    from: `${env.SENDER_NAME ?? "Naeleseneh Properties"} <${env.SENDER_EMAIL ?? "no-reply@example.com"}>`,
  },
  urls: {
    signUp: `${siteUrl}/verify-email`,
    changeEmail: `${siteUrl}/confirm-email-change`,
    recovery: `${siteUrl}/reset-password`,
  },
}).attachUserCallbacks({ createUser: internal.users.createUser, onSignIn: internal.roles.onSignIn });
