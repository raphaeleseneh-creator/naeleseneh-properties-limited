import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { availabilityValidator, moderationStatus } from "./schema";
import {
  getPostUsage,
  getVerifiedEmail,
  postingMonth,
  requireRealtor,
  requireStaff,
  requireUser,
  slugify,
} from "./lib";

const MAX_PHOTOS = 8;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const transactionValidator = v.union(v.literal("sale"), v.literal("rent"), v.literal("lease"));
const categoryValidator = v.union(v.literal("land"), v.literal("residential"), v.literal("commercial"));

const publicListingValidator = v.object({
  _id: v.id("listings"),
  referenceCode: v.optional(v.string()),
  slug: v.optional(v.string()),
  title: v.string(),
  summary: v.string(),
  description: v.string(),
  transactionType: transactionValidator,
  category: categoryValidator,
  location: v.object({ area: v.string(), city: v.string(), state: v.string() }),
  priceNumeric: v.number(),
  priceDisplay: v.string(),
  priceCadence: v.optional(v.string()),
  availability: availabilityValidator,
  featured: v.boolean(),
  specifications: v.object({
    landSize: v.string(),
    titleDocument: v.string(),
    bedrooms: v.optional(v.number()),
    bathrooms: v.optional(v.number()),
  }),
  features: v.array(v.string()),
  photoUrls: v.array(v.string()),
  attribution: v.object({
    name: v.optional(v.string()),
    company: v.optional(v.string()),
  }),
  updatedAt: v.number(),
});

const dashboardListingValidator = v.object({
  _id: v.id("listings"),
  _creationTime: v.number(),
  ownerUserId: v.optional(v.id("users")),
  referenceCode: v.optional(v.string()),
  slug: v.optional(v.string()),
  title: v.string(),
  summary: v.string(),
  description: v.string(),
  transactionType: transactionValidator,
  category: categoryValidator,
  area: v.string(),
  city: v.string(),
  state: v.string(),
  priceNumeric: v.number(),
  priceDisplay: v.string(),
  priceCadence: v.optional(v.string()),
  availability: availabilityValidator,
  landSize: v.string(),
  titleDocument: v.string(),
  bedrooms: v.optional(v.number()),
  bathrooms: v.optional(v.number()),
  features: v.array(v.string()),
  photoUrls: v.array(v.string()),
  moderationStatus,
  featured: v.boolean(),
  reviewNotes: v.optional(v.string()),
  attributionName: v.optional(v.string()),
  attributionCompany: v.optional(v.string()),
  attributionPhone: v.optional(v.string()),
  updatedAt: v.number(),
});

const listingInput = {
  title: v.string(),
  description: v.string(),
  transactionType: transactionValidator,
  category: categoryValidator,
  area: v.string(),
  city: v.string(),
  state: v.string(),
  priceNumeric: v.number(),
  priceCadence: v.optional(v.string()),
  landSize: v.string(),
  titleDocument: v.string(),
  bedrooms: v.optional(v.number()),
  bathrooms: v.optional(v.number()),
  features: v.array(v.string()),
  photoStorageIds: v.array(v.id("_storage")),
};

function clean(value: string, max: number) {
  return value.trim().slice(0, max);
}

async function withPhotoUrls(ctx: QueryCtx, row: Doc<"listings">) {
  const photoUrls = (await Promise.all(row.photoStorageIds.map((id) => ctx.storage.getUrl(id))))
    .filter((url): url is string => url !== null);
  return {
    _id: row._id,
    _creationTime: row._creationTime,
    ownerUserId: row.ownerUserId,
    referenceCode: row.referenceCode,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    description: row.description,
    transactionType: row.transactionType,
    category: row.category,
    area: row.area,
    city: row.city,
    state: row.state,
    priceNumeric: row.priceNumeric,
    priceDisplay: row.priceDisplay,
    priceCadence: row.priceCadence,
    availability: row.availability,
    landSize: row.landSize,
    titleDocument: row.titleDocument,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    features: row.features,
    photoUrls,
    moderationStatus: row.moderationStatus,
    featured: row.featured,
    reviewNotes: row.reviewNotes,
    attributionName: row.attributionName,
    attributionCompany: row.attributionCompany,
    attributionPhone: row.attributionPhone,
    updatedAt: row.updatedAt,
  };
}

async function publicView(ctx: any, row: any) {
  const photoUrls = (await Promise.all(row.photoStorageIds.map((id: any) => ctx.storage.getUrl(id))))
    .filter((url): url is string => url !== null);
  return {
    _id: row._id,
    referenceCode: row.referenceCode,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    description: row.description,
    transactionType: row.transactionType,
    category: row.category,
    location: { area: row.area, city: row.city, state: row.state },
    priceNumeric: row.priceNumeric,
    priceDisplay: row.priceDisplay,
    priceCadence: row.priceCadence,
    availability: row.availability,
    featured: row.featured,
    specifications: {
      landSize: row.landSize,
      titleDocument: row.titleDocument,
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
    },
    features: row.features,
    photoUrls,
    attribution: {
      name: row.attributionName,
      company: row.attributionCompany,
    },
    updatedAt: row.updatedAt,
  };
}

// Shared checks for new and edited listings.
function validateDetails(args: { title: string; description: string; area: string; city: string; state: string; priceNumeric: number }) {
  if (clean(args.title, 140).length < 5) throw new Error("Title is too short");
  if (clean(args.description, 4000).length < 20) throw new Error("Description is too short");
  if (!clean(args.area, 100) || !clean(args.city, 100) || !clean(args.state, 100)) {
    throw new Error("Area, city, and state are required");
  }
  if (!Number.isFinite(args.priceNumeric) || args.priceNumeric <= 0) {
    throw new Error("Price must be greater than zero");
  }
}

async function validatePhotos(ctx: MutationCtx, photoStorageIds: Id<"_storage">[]) {
  if (photoStorageIds.length > MAX_PHOTOS) throw new Error("Upload no more than eight photos");
  if (new Set(photoStorageIds).size !== photoStorageIds.length) {
    throw new Error("Duplicate photos are not allowed");
  }
  for (const storageId of photoStorageIds) {
    const metadata = await ctx.db.system.get("_storage", storageId);
    if (!metadata) throw new Error("An uploaded photo could not be found");
    if (!metadata.contentType || !ALLOWED_PHOTO_TYPES.has(metadata.contentType.toLowerCase())) {
      throw new Error("Photos must be JPG, PNG, WebP, or AVIF files");
    }
    if (metadata.size > MAX_PHOTO_BYTES) throw new Error("Each photo must be 8 MB or smaller");
  }
}

function priceDisplay(priceNumeric: number) {
  return `₦${Math.round(priceNumeric).toLocaleString("en-NG")}`;
}

// Realtors post straight to the public site, within their monthly allowance.
async function assertCanPost(ctx: MutationCtx, realtor: Doc<"users">) {
  if (!realtor.name || !realtor.phone || !realtor.agencyName) {
    throw new Error("Complete your name, phone and agency in your profile first");
  }
  if (realtor.monthlyPostLimit === undefined) return;
  const used = (await getPostUsage(ctx, realtor._id))?.count ?? 0;
  if (used >= realtor.monthlyPostLimit) {
    throw new Error("You have reached your posting limit for this month. Contact the office.");
  }
}

async function recordPost(ctx: MutationCtx, userId: Id<"users">) {
  const usage = await getPostUsage(ctx, userId);
  if (usage) await ctx.db.patch(usage._id, { count: usage.count + 1 });
  else await ctx.db.insert("postUsage", { userId, month: postingMonth(Date.now()), count: 1 });
}

// Staff may manage any listing; a realtor only their own.
async function requireListingManager(ctx: MutationCtx, row: Doc<"listings"> | null) {
  const user = await requireRealtor(ctx);
  if (user.role !== "staff" && row && row.ownerUserId !== user._id) {
    throw new Error("Not authorized");
  }
  return user;
}

export const generateUploadUrl = mutation({
  // forEdit: photos for an existing listing, which does not use up a post.
  args: { forEdit: v.optional(v.boolean()) },
  returns: v.string(),
  handler: async (ctx, { forEdit }) => {
    const user = await requireRealtor(ctx);
    if (user.role === "realtor" && !forEdit) await assertCanPost(ctx, user);
    return ctx.storage.generateUploadUrl();
  },
});

export const submit = mutation({
  args: {
    ...listingInput,
    ownerUserId: v.optional(v.id("users")),
    attributionName: v.optional(v.string()),
    attributionCompany: v.optional(v.string()),
    attributionPhone: v.optional(v.string()),
    publishNow: v.optional(v.boolean()),
    termsAccepted: v.boolean(),
  },
  returns: v.object({ id: v.id("listings"), status: moderationStatus }),
  handler: async (ctx, args) => {
    const actor = await requireRealtor(ctx);
    const isStaff = actor.role === "staff";
    if (!isStaff) await assertCanPost(ctx, actor);
    if (!args.termsAccepted) throw new Error("Confirm that you are authorised to list this property");
    const title = clean(args.title, 140);
    const description = clean(args.description, 4000);
    validateDetails(args);
    await validatePhotos(ctx, args.photoStorageIds);

    let owner = actor;
    if (isStaff && args.ownerUserId) {
      const selected = await ctx.db.get(args.ownerUserId);
      if (!selected || selected.role !== "realtor") throw new Error("Select a valid realtor");
      owner = selected;
    }
    const ownerEmail = await getVerifiedEmail(ctx, owner);
    // A realtor's own listing, or one staff assign to them, always shows that
    // realtor's profile. Only company listings take typed-in details.
    const realtorListing = owner.role === "realtor";
    const attribution = realtorListing
      ? { name: owner.name, company: owner.agencyName, phone: owner.phone }
      : {
          name: args.attributionName ?? owner.name,
          company: args.attributionCompany ?? owner.agencyName ?? "Naeleseneh Properties Limited",
          phone: args.attributionPhone ?? owner.phone,
        };
    const status: "approved" | "pending_review" = !isStaff || args.publishNow ? "approved" : "pending_review";
    const now = Date.now();
    const referenceCode = status === "approved" ? `NPL-${now.toString().slice(-6)}` : undefined;
    const slug = referenceCode ? slugify(`${title}-${referenceCode}`) : undefined;
    const id = await ctx.db.insert("listings", {
      submitterRole: realtorListing ? "realtor" : "owner",
      submitterName: owner.name ?? args.attributionName?.trim() ?? "Naeleseneh representative",
      submitterEmail: ownerEmail ?? "office@naeleseneh.com",
      submitterPhone: owner.phone ?? args.attributionPhone?.trim() ?? "Not provided",
      agencyName: owner.agencyName,
      ownerUserId: owner._id,
      attributionName: clean(attribution.name ?? "", 120) || undefined,
      attributionCompany: clean(attribution.company ?? "", 140) || undefined,
      attributionPhone: clean(attribution.phone ?? "", 40) || undefined,
      referenceCode,
      slug,
      title,
      summary: description.slice(0, 180),
      description,
      transactionType: args.transactionType,
      category: args.category,
      area: clean(args.area, 100),
      city: clean(args.city, 100),
      state: clean(args.state, 100),
      priceNumeric: args.priceNumeric,
      priceDisplay: priceDisplay(args.priceNumeric),
      priceCadence: args.priceCadence ? clean(args.priceCadence, 60) : undefined,
      availability: "Available",
      landSize: clean(args.landSize, 80),
      titleDocument: clean(args.titleDocument, 120),
      bedrooms: args.bedrooms,
      bathrooms: args.bathrooms,
      features: args.features.slice(0, 20).map((item) => clean(item, 120)).filter(Boolean),
      photoStorageIds: args.photoStorageIds,
      authorizationConfirmedAt: now,
      moderationStatus: status,
      featured: false,
      reviewedBy: isStaff && status === "approved" ? actor.name ?? "Staff" : undefined,
      reviewedAt: isStaff && status === "approved" ? now : undefined,
      updatedAt: now,
    });
    if (!isStaff) await recordPost(ctx, actor._id);
    if (status === "pending_review") {
      await ctx.scheduler.runAfter(0, internal.notify.newSubmission, { listingId: id });
    }
    return { id, status };
  },
});

export const listApproved = query({
  args: {},
  returns: v.array(publicListingValidator),
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("listings")
      .withIndex("by_status", (q) => q.eq("moderationStatus", "approved"))
      .order("desc")
      .take(200);
    return Promise.all(rows.map((row) => publicView(ctx, row)));
  },
});

export const getApprovedBySlug = query({
  args: { slug: v.string() },
  returns: v.union(v.null(), publicListingValidator),
  handler: async (ctx, { slug }) => {
    const row = await ctx.db.query("listings").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
    if (!row || row.moderationStatus !== "approved") return null;
    return publicView(ctx, row);
  },
});

export const listMine = query({
  args: {},
  returns: v.array(dashboardListingValidator),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (user.role !== "realtor" || user.approvalStatus !== "approved") return [];
    const rows = await ctx.db
      .query("listings")
      .withIndex("by_owner", (q) => q.eq("ownerUserId", user._id))
      .order("desc")
      .take(200);
    return Promise.all(rows.map((row) => withPhotoUrls(ctx, row)));
  },
});

export const listForReview = query({
  args: { status: v.optional(moderationStatus) },
  returns: v.array(dashboardListingValidator),
  handler: async (ctx, { status }) => {
    await requireStaff(ctx);
    const rows = status
      ? await ctx.db.query("listings").withIndex("by_status", (q) => q.eq("moderationStatus", status)).order("desc").take(300)
      : await ctx.db.query("listings").order("desc").take(300);
    return Promise.all(rows.map((row) => withPhotoUrls(ctx, row)));
  },
});

export const setAvailability = mutation({
  args: { id: v.id("listings"), availability: availabilityValidator },
  returns: v.null(),
  handler: async (ctx, { id, availability }) => {
    const row = await ctx.db.get(id);
    await requireListingManager(ctx, row);
    if (!row || row.moderationStatus !== "approved") {
      throw new Error("Only approved listings can have availability changed");
    }
    await ctx.db.patch(id, { availability, updatedAt: Date.now() });
    return null;
  },
});

export const review = mutation({
  args: {
    id: v.id("listings"),
    decision: v.union(v.literal("approved"), v.literal("rejected"), v.literal("changes_requested")),
    notes: v.optional(v.string()),
    referenceCode: v.optional(v.string()),
    featured: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const staff = await requireStaff(ctx);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Listing not found");
    const patch: Record<string, unknown> = {
      moderationStatus: args.decision,
      reviewNotes: args.notes ? clean(args.notes, 1000) : row.reviewNotes,
      reviewedBy: staff.name ?? "Staff",
      reviewedAt: Date.now(),
      updatedAt: Date.now(),
    };
    if (args.featured !== undefined) patch.featured = args.featured;
    if (args.decision === "approved") {
      const referenceCode = clean(args.referenceCode ?? row.referenceCode ?? `NPL-${Date.now().toString().slice(-6)}`, 40);
      let slug = slugify(`${row.title}-${referenceCode}`);
      const clash = await ctx.db.query("listings").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
      if (clash && clash._id !== row._id) slug = `${slug}-${Date.now().toString(36)}`;
      patch.referenceCode = referenceCode;
      patch.slug = slug;
    }
    await ctx.db.patch(args.id, patch);
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("listings") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id);
    await requireListingManager(ctx, row);
    if (!row) return null;
    await Promise.all(row.photoStorageIds.map((storageId) => ctx.storage.delete(storageId)));
    await ctx.db.delete(id);
    return null;
  },
});

// Edit an existing listing. Staff may edit any listing, a realtor only their
// own. Edits do not count toward a realtor's monthly posts.
export const update = mutation({
  args: {
    id: v.id("listings"),
    ...listingInput,
    // Photos already on the listing to keep, by their position in photoUrls.
    keepPhotoIndexes: v.array(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, { id, keepPhotoIndexes, photoStorageIds: added, ...args }) => {
    const row = await ctx.db.get(id);
    await requireListingManager(ctx, row);
    if (!row) throw new Error("Listing not found");
    validateDetails(args);
    const kept = [...new Set(keepPhotoIndexes)]
      .filter((index) => Number.isInteger(index) && index >= 0 && index < row.photoStorageIds.length)
      .sort((a, b) => a - b)
      .map((index) => row.photoStorageIds[index]);
    const photos = [...kept, ...added];
    await validatePhotos(ctx, photos);
    const description = clean(args.description, 4000);
    await ctx.db.patch(id, {
      title: clean(args.title, 140),
      summary: description.slice(0, 180),
      description,
      transactionType: args.transactionType,
      category: args.category,
      area: clean(args.area, 100),
      city: clean(args.city, 100),
      state: clean(args.state, 100),
      priceNumeric: args.priceNumeric,
      priceDisplay: priceDisplay(args.priceNumeric),
      priceCadence: args.priceCadence ? clean(args.priceCadence, 60) || undefined : undefined,
      landSize: clean(args.landSize, 80),
      titleDocument: clean(args.titleDocument, 120),
      bedrooms: args.bedrooms,
      bathrooms: args.bathrooms,
      features: args.features.slice(0, 20).map((item) => clean(item, 120)).filter(Boolean),
      photoStorageIds: photos,
      updatedAt: Date.now(),
    });
    const removed = row.photoStorageIds.filter((storageId) => !kept.includes(storageId));
    await Promise.all(removed.map((storageId) => ctx.storage.delete(storageId)));
    return null;
  },
});

export const setFeatured = mutation({
  args: { id: v.id("listings"), featured: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { id, featured }) => {
    await requireStaff(ctx);
    const row = await ctx.db.get(id);
    if (!row) throw new Error("Listing not found");
    await ctx.db.patch(id, { featured, updatedAt: Date.now() });
    return null;
  },
});
