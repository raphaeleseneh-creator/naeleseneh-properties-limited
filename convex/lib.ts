import { getAuthUserId } from "@convex-dev/auth/server";
import { components } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

/** Signed-in user document, or throws. */
export async function requireUser(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error("Not authenticated");
  const user = await ctx.db.get(userId as Id<"users">);
  if (!user) throw new Error("Not authenticated");
  return user;
}

/**
 * Staff gate. Role and approval are read from the database (never from the
 * client). Staff roles can only be assigned through verified-email flows.
 */
export async function requireStaff(ctx: QueryCtx | MutationCtx) {
  const user = await requireUser(ctx);
  if (
    user.role !== "staff" ||
    user.approvalStatus !== "approved"
  ) {
    throw new Error("Not authorized");
  }
  return user;
}

/** Approved realtor (staff also pass). */
export async function requireRealtor(ctx: QueryCtx | MutationCtx) {
  const user = await requireUser(ctx);
  const okRole = user.role === "realtor" || user.role === "staff";
  if (!okRole || user.approvalStatus !== "approved") {
    throw new Error("Not authorized");
  }
  return user;
}

/** The address held for an email-and-password account, if it has one. */
export async function getPasswordEmail(ctx: QueryCtx | MutationCtx, userId: Id<"users">) {
  const email = await ctx.runQuery(components.authEmail.verifiedEmails.getPrimaryEmail, { userId });
  return email?.toLowerCase() ?? null;
}

/** An address the user has proved they own, by email link or by Google. */
export async function getVerifiedEmail(ctx: QueryCtx | MutationCtx, user: Doc<"users">) {
  const passwordEmail = await getPasswordEmail(ctx, user._id);
  if (passwordEmail) return passwordEmail;
  return user.emailVerificationTime && user.email ? user.email : null;
}

/** Every account that has proved it owns this (lower-case) address. */
export async function findUsersByVerifiedEmail(ctx: MutationCtx, email: string) {
  const matches = new Map<Id<"users">, Doc<"users">>();
  const lookup = await ctx.runMutation(components.authEmail.verifiedEmails.lookupEmail, { email });
  if (lookup.success) {
    const userId = ctx.db.normalizeId("users", lookup.userId);
    const user = userId ? await ctx.db.get(userId) : null;
    if (user) matches.set(user._id, user);
  } else if (lookup.userError.error === "RATE_LIMITED") {
    throw new Error("Too many attempts. Wait a moment and try again.");
  }
  const googleUsers = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).take(10);
  for (const user of googleUsers) {
    if ((await getVerifiedEmail(ctx, user)) === email) matches.set(user._id, user);
  }
  return [...matches.values()];
}

/** Calendar month used for posting limits. Lagos is UTC+1 all year. */
export function postingMonth(now: number) {
  return new Date(now + 60 * 60 * 1000).toISOString().slice(0, 7);
}

export async function getPostUsage(ctx: QueryCtx | MutationCtx, userId: Id<"users">) {
  return ctx.db
    .query("postUsage")
    .withIndex("by_user_and_month", (q) => q.eq("userId", userId).eq("month", postingMonth(Date.now())))
    .unique();
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
