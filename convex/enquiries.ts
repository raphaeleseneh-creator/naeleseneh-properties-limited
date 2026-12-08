import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { requireStaff } from "./lib";
import { enquiryStatusValidator, enquiryTypeValidator } from "./schema";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// How many enquiries one email address may send in ten minutes.
const BURST_LIMIT = 5;
const BURST_WINDOW_MS = 10 * 60 * 1000;

const enquiryValidator = v.object({
  _id: v.id("enquiries"),
  _creationTime: v.number(),
  reference: v.string(),
  type: enquiryTypeValidator,
  name: v.string(),
  email: v.string(),
  phone: v.string(),
  message: v.string(),
  propertyRef: v.optional(v.string()),
  propertyTitle: v.optional(v.string()),
  preferredWindow: v.optional(v.string()),
  sourcePage: v.optional(v.string()),
  status: enquiryStatusValidator,
  staffNotes: v.optional(v.string()),
  handledBy: v.optional(v.string()),
  updatedAt: v.number(),
});

function clean(value: string | undefined, max: number) {
  const trimmed = (value ?? "").trim().slice(0, max);
  return trimmed || undefined;
}

// Public: anyone on the website can send an enquiry without signing in.
export const submit = mutation({
  args: {
    type: enquiryTypeValidator,
    name: v.string(),
    email: v.string(),
    phone: v.string(),
    message: v.string(),
    propertyRef: v.optional(v.string()),
    propertyTitle: v.optional(v.string()),
    preferredWindow: v.optional(v.string()),
    sourcePage: v.optional(v.string()),
    // Hidden form field that people leave empty and spam bots fill in.
    website: v.optional(v.string()),
  },
  returns: v.object({ reference: v.string() }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const reference = `ENQ-${now.toString(36).toUpperCase().slice(-6)}`;
    if (args.website) return { reference };

    const name = clean(args.name, 120);
    const email = clean(args.email, 200)?.toLowerCase();
    const phone = clean(args.phone, 40);
    const message = clean(args.message, 3000);
    if (!name || name.length < 2) throw new Error("Enter your full name");
    if (!email || !EMAIL_PATTERN.test(email)) throw new Error("Enter a valid email address");
    if (!phone || phone.replace(/\D/g, "").length < 7) throw new Error("Enter a valid phone number");
    if (!message || message.length < 5) throw new Error("Tell us a little about your enquiry");

    const recent = await ctx.db
      .query("enquiries")
      .withIndex("by_email", (q) => q.eq("email", email))
      .order("desc")
      .take(BURST_LIMIT);
    if (recent.length >= BURST_LIMIT && now - recent[BURST_LIMIT - 1]._creationTime < BURST_WINDOW_MS) {
      throw new Error("We have received several messages from this email. Please wait a few minutes.");
    }

    const id = await ctx.db.insert("enquiries", {
      reference,
      type: args.type,
      name,
      email,
      phone,
      message,
      propertyRef: clean(args.propertyRef, 40),
      propertyTitle: clean(args.propertyTitle, 160),
      preferredWindow: args.type === "Inspection Request" ? clean(args.preferredWindow, 80) : undefined,
      sourcePage: clean(args.sourcePage, 40),
      status: "new",
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.notify.newEnquiry, { enquiryId: id });
    return { reference };
  },
});

export const list = query({
  args: {},
  returns: v.array(enquiryValidator),
  handler: async (ctx) => {
    await requireStaff(ctx);
    return ctx.db.query("enquiries").order("desc").take(500);
  },
});

export const update = mutation({
  args: {
    id: v.id("enquiries"),
    status: v.optional(enquiryStatusValidator),
    staffNotes: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { id, status, staffNotes }) => {
    const staff = await requireStaff(ctx);
    const row = await ctx.db.get(id);
    if (!row) throw new Error("Enquiry not found");
    await ctx.db.patch(id, {
      ...(status ? { status } : {}),
      ...(staffNotes !== undefined ? { staffNotes: staffNotes.trim().slice(0, 4000) || undefined } : {}),
      handledBy: staff.name ?? "Staff",
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("enquiries") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await requireStaff(ctx);
    if (await ctx.db.get(id)) await ctx.db.delete(id);
    return null;
  },
});
