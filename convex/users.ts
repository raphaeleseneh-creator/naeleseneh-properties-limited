import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { env, internalMutation, mutation, query } from "./_generated/server";

// Every new account starts with no privileges. The client cannot choose role or
// approval fields; access comes from staff (convex/roles.ts).

// Email and password. The address is verified later and held by the auth email
// component.
export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("emailPassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => {
    return ctx.db.insert("users", {
      role: "none",
      approvalStatus: "pending",
    });
  },
});

// First Google sign-in. Google has already verified the address.
export const createGoogleUser = internalMutation({
  args: {
    method: v.object({ name: v.literal("google"), profile: vGoogleProfile }),
  },
  returns: v.id("users"),
  handler: async (ctx, { method }) => {
    const { profile } = method;
    const email = profile.email?.trim().toLowerCase();
    if (!email || !profile.emailVerified) {
      throw new ConvexError("Google has not verified this email address");
    }
    const verified = { email, emailVerificationTime: Date.now() };

    // Same person already registered with email and password: keep one account.
    const lookup = await ctx.runMutation(components.authEmail.verifiedEmails.lookupEmail, { email });
    if (lookup.success) {
      const userId = ctx.db.normalizeId("users", lookup.userId);
      if (userId && (await ctx.db.get(userId))) {
        await ctx.db.patch(userId, verified);
        return userId;
      }
    } else if (lookup.userError.error === "RATE_LIMITED") {
      throw new ConvexError("Too many attempts. Wait a moment and try again.");
    }

    return ctx.db.insert("users", {
      ...verified,
      name: profile.name,
      image: profile.picture,
      role: "none",
      approvalStatus: "pending",
    });
  },
});

// Stops email sign-up from creating a second account for a Google user. The
// lookup call is rate limited, so this cannot be used to probe many addresses.
export const emailUsesGoogle = mutation({
  args: { email: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const lookup = await ctx.runMutation(components.authEmail.verifiedEmails.lookupEmail, { email });
    // A password account (sign-up reports EMAIL_TAKEN itself) or rate limited.
    if (lookup.success || lookup.userError.error === "RATE_LIMITED") return false;
    const user = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).first();
    return user?.emailVerificationTime !== undefined;
  },
});

// Which sign-in options are ready to use, so the form never promises an email
// that cannot be delivered.
export const signInOptions = query({
  args: {},
  returns: v.object({ google: v.boolean(), email: v.boolean() }),
  handler: async () => {
    const gmail = Boolean(env.GMAIL_USER && env.GMAIL_APP_PASSWORD);
    // The resend.dev test sender only reaches the Resend account owner.
    const resendReady = Boolean(
      env.RESEND_API_KEY?.startsWith("re_") && env.SENDER_EMAIL && !env.SENDER_EMAIL.endsWith("@resend.dev"),
    );
    return {
      google: env.AUTH_GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com"),
      email: gmail || resendReady,
    };
  },
});
