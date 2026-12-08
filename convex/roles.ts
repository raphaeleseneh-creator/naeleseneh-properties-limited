import { v } from "convex/values";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import type { Doc } from "./_generated/dataModel";
import { env, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { approvalValidator, roleValidator } from "./schema";
import {
  findUsersByVerifiedEmail,
  getPasswordEmail,
  getPostUsage,
  getVerifiedEmail,
  requireStaff,
  requireUser,
} from "./lib";

const grantableRole = v.union(v.literal("realtor"), v.literal("staff"));

const accountFields = {
  _id: v.id("users"),
  email: v.union(v.string(), v.null()),
  name: v.optional(v.string()),
  image: v.optional(v.string()),
  phone: v.optional(v.string()),
  agencyName: v.optional(v.string()),
  emailVerified: v.boolean(),
  role: roleValidator,
  isDeveloper: v.boolean(),
  approvalStatus: approvalValidator,
  monthlyPostLimit: v.optional(v.number()),
  postsThisMonth: v.number(),
};

async function accountView(ctx: QueryCtx, user: Doc<"users">, passwordEmail?: string | null) {
  const [email, usage] = await Promise.all([
    passwordEmail === undefined
      ? getVerifiedEmail(ctx, user)
      : Promise.resolve(passwordEmail ?? (user.emailVerificationTime ? user.email ?? null : null)),
    user.role === "realtor" ? getPostUsage(ctx, user._id) : Promise.resolve(null),
  ]);
  return {
    _id: user._id,
    email,
    name: user.name,
    image: user.image,
    phone: user.phone,
    agencyName: user.agencyName,
    emailVerified: email !== null,
    role: user.role,
    isDeveloper: user.isDeveloper === true,
    approvalStatus: user.approvalStatus,
    monthlyPostLimit: user.monthlyPostLimit,
    postsThisMonth: usage?.count ?? 0,
  };
}

function developerExists(ctx: QueryCtx) {
  return ctx.db
    .query("users")
    .withIndex("by_developer", (q) => q.eq("isDeveloper", true))
    .first();
}

function isBootstrapEmail(email: string | null) {
  const configured = env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(configured && email === configured);
}

async function pendingInvites(ctx: QueryCtx, email: string) {
  const invites = await ctx.db
    .query("invites")
    .withIndex("by_email", (q) => q.eq("email", email))
    .take(50);
  return invites.filter((invite) => !invite.claimedAt);
}

async function removeInvites(ctx: MutationCtx, email: string) {
  for (const invite of await pendingInvites(ctx, email)) await ctx.db.delete(invite._id);
}

// Current user's own access state (safe fields only).
export const me = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ ...accountFields, hasPassword: v.boolean(), canBootstrap: v.boolean() }),
  ),
  handler: async (ctx) => {
    let user;
    try {
      user = await requireUser(ctx);
    } catch {
      return null;
    }
    const passwordEmail = await getPasswordEmail(ctx, user._id);
    const account = await accountView(ctx, user, passwordEmail);
    return {
      ...account,
      hasPassword: passwordEmail !== null,
      canBootstrap: isBootstrapEmail(account.email) && !(await developerExists(ctx)),
    };
  },
});

export const updateProfile = mutation({
  args: {
    name: v.string(),
    phone: v.string(),
    agencyName: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = args.name.trim().slice(0, 120);
    const phone = args.phone.trim().slice(0, 40);
    const agencyName = args.agencyName?.trim().slice(0, 140) || undefined;
    if (name.length < 2) throw new Error("Enter your full name");
    if (phone.length < 7) throw new Error("Enter a valid phone number");
    if (user.role === "realtor" && !agencyName) throw new Error("Enter your agency or business name");
    await ctx.db.patch(user._id, { name, phone, agencyName });
    return null;
  },
});

// Staff: accounts with a verified email (unfinished sign-ups are left out).
export const listUsers = query({
  args: {},
  returns: v.array(v.object({ ...accountFields, _creationTime: v.number() })),
  handler: async (ctx) => {
    await requireStaff(ctx);
    const users = await ctx.db.query("users").order("desc").take(500);
    const accounts = await Promise.all(
      users.map(async (user) => ({
        ...(await accountView(ctx, user)),
        _creationTime: user._creationTime,
      })),
    );
    const rank = { staff: 0, realtor: 1, none: 2 };
    return accounts
      .filter((account) => account.emailVerified)
      .sort((a, b) => rank[a.role] - rank[b.role]);
  },
});

// Staff: approve / reject / suspend an account and set its role.
export const setAccess = mutation({
  args: {
    userId: v.id("users"),
    role: roleValidator,
    approvalStatus: approvalValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const staff = await requireStaff(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("User not found");
    if (target.isDeveloper) throw new Error("Developer administrator access is protected");
    if ((target.role === "staff" || args.role === "staff") && !staff.isDeveloper) {
      throw new Error("Only the developer administrator can manage staff access");
    }
    if (target._id === staff._id) throw new Error("You cannot change your own access");
    const email = await getVerifiedEmail(ctx, target);
    if (args.approvalStatus === "approved" && args.role !== "none" && !email) {
      throw new Error("The user's email is not verified yet");
    }
    await ctx.db.patch(args.userId, {
      role: args.role,
      approvalStatus: args.approvalStatus,
      approvedBy: args.approvalStatus === "approved" ? staff._id : undefined,
      approvedAt: args.approvalStatus === "approved" ? Date.now() : undefined,
    });
    // An older invitation must not undo this decision.
    if (email) await removeInvites(ctx, email);
    return null;
  },
});

// Staff: allow an email to act as realtor/staff. An existing account gets access
// now; otherwise the invitation applies when that address is first verified.
export const invite = mutation({
  args: { email: v.string(), role: grantableRole },
  returns: v.object({ granted: v.boolean() }),
  handler: async (ctx, args) => {
    const staff = await requireStaff(ctx);
    const email = args.email.trim().toLowerCase();
    if (args.role === "staff" && !staff.isDeveloper) {
      throw new Error("Only the developer administrator can invite staff");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");

    const waiting = await pendingInvites(ctx, email);
    const accounts = await findUsersByVerifiedEmail(ctx, email);
    for (const account of accounts) {
      if (account.isDeveloper || account._id === staff._id) {
        throw new Error("That account's access cannot be changed");
      }
    }
    const touchesStaff =
      accounts.some((account) => account.role === "staff") ||
      waiting.some((invitation) => invitation.role === "staff");
    if (touchesStaff && !staff.isDeveloper) {
      throw new Error("Only the developer administrator can manage staff access");
    }

    await removeInvites(ctx, email);
    if (accounts.length === 0) {
      await ctx.db.insert("invites", { email, role: args.role, invitedBy: staff._id, createdAt: Date.now() });
      return { granted: false };
    }
    for (const account of accounts) {
      await ctx.db.patch(account._id, {
        role: args.role,
        approvalStatus: "approved",
        approvedBy: staff._id,
        approvedAt: Date.now(),
      });
    }
    return { granted: true };
  },
});

// Staff: emails that are allowed but have not signed in yet.
export const listInvites = query({
  args: {},
  returns: v.array(v.object({ _id: v.id("invites"), email: v.string(), role: grantableRole })),
  handler: async (ctx) => {
    await requireStaff(ctx);
    const invites = await ctx.db.query("invites").order("desc").take(500);
    return invites
      .filter((invitation) => !invitation.claimedAt)
      .map(({ _id, email, role }) => ({ _id, email, role }));
  },
});

export const cancelInvite = mutation({
  args: { inviteId: v.id("invites") },
  returns: v.null(),
  handler: async (ctx, { inviteId }) => {
    const staff = await requireStaff(ctx);
    const invitation = await ctx.db.get(inviteId);
    if (!invitation) return null;
    if (invitation.role === "staff" && !staff.isDeveloper) {
      throw new Error("Only the developer administrator can manage staff access");
    }
    await ctx.db.delete(inviteId);
    return null;
  },
});

// Staff: set how many properties a realtor may post each month.
export const setPostLimit = mutation({
  args: { userId: v.id("users"), limit: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { userId, limit }) => {
    await requireStaff(ctx);
    const target = await ctx.db.get(userId);
    if (!target || target.role !== "realtor") throw new Error("Select a valid realtor");
    if (limit !== null && (!Number.isInteger(limit) || limit < 0 || limit > 1000)) {
      throw new Error("Enter a whole number from 0 to 1000, or leave it blank for no limit");
    }
    await ctx.db.patch(userId, { monthlyPostLimit: limit ?? undefined });
    return null;
  },
});

// Signed-in user with a VERIFIED email claims a matching invitation.
export const claimInvite = mutation({
  args: {},
  returns: v.union(
    v.object({ claimed: v.literal(false) }),
    v.object({ claimed: v.literal(true), role: grantableRole }),
  ),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    // Only a new account claims. Removed or suspended accounts stay that way
    // until staff change them.
    if (user.isDeveloper || user.role !== "none" || user.approvalStatus !== "pending") {
      return { claimed: false as const };
    }
    const email = await getVerifiedEmail(ctx, user);
    if (!email) throw new Error("Verify your email first");
    const invitation = (await pendingInvites(ctx, email))[0];
    if (!invitation) return { claimed: false as const };
    const inviter = await ctx.db.get(invitation.invitedBy);
    if (!inviter || inviter.role !== "staff" || inviter.approvalStatus !== "approved" ||
        (invitation.role === "staff" && !inviter.isDeveloper)) {
      throw new Error("This invitation is no longer valid. Contact the administrator.");
    }
    await ctx.db.patch(invitation._id, { claimedAt: Date.now() });
    await ctx.db.patch(user._id, {
      role: invitation.role,
      approvalStatus: "approved",
      approvedBy: invitation.invitedBy,
      approvedAt: Date.now(),
    });
    return { claimed: true as const, role: invitation.role };
  },
});

// Resolve access before issuing the session, avoiding a second browser request
// and a flash of the buyer account screen after a successful sign-in.
export const onSignIn = internalMutation({
  args: {
    userId: v.id("users"),
    method: v.union(
      v.object({ name: v.literal("google"), profile: vGoogleProfile }),
      v.object({ name: v.literal("emailPassword"), profile: v.object({}) }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user) throw new Error("Account not found");
    // Never restore privileges to suspended or removed users on sign-in.
    if (user.isDeveloper || user.approvalStatus === "suspended" || user.approvalStatus === "rejected") return null;
    const email = await getVerifiedEmail(ctx, user);
    if (!email) return null;
    if (isBootstrapEmail(email) && !(await developerExists(ctx))) {
      await ctx.db.patch(userId, {
        role: "staff", isDeveloper: true, approvalStatus: "approved",
        approvedBy: userId, approvedAt: Date.now(),
      });
      return null;
    }
    if (user.role !== "none" || user.approvalStatus !== "pending") return null;
    const invitation = (await pendingInvites(ctx, email))[0];
    if (!invitation) return null;
    const inviter = await ctx.db.get(invitation.invitedBy);
    if (!inviter || inviter.role !== "staff" || inviter.approvalStatus !== "approved" ||
        (invitation.role === "staff" && !inviter.isDeveloper)) return null;
    await ctx.db.patch(invitation._id, { claimedAt: Date.now() });
    await ctx.db.patch(userId, {
      role: invitation.role, approvalStatus: "approved",
      approvedBy: invitation.invitedBy, approvedAt: Date.now(),
    });
    return null;
  },
});

// One-time first-admin bootstrap. The allowed email is set only as a Convex
// deployment environment variable. The signed-in account must have verified
// control of that address, and bootstrap is disabled once a developer exists.
export const bootstrapFirstStaff = mutation({
  args: {},
  returns: v.object({ ok: v.literal(true) }),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (!env.BOOTSTRAP_ADMIN_EMAIL?.trim()) throw new Error("First-staff bootstrap is not configured");
    if (!isBootstrapEmail(await getVerifiedEmail(ctx, user))) {
      throw new Error("This account is not the configured first administrator");
    }
    if (await developerExists(ctx)) {
      throw new Error("Developer administrator setup has already been completed");
    }
    await ctx.db.patch(user._id, {
      role: "staff",
      isDeveloper: true,
      approvalStatus: "approved",
      approvedBy: user._id,
      approvedAt: Date.now(),
    });
    return { ok: true as const };
  },
});
