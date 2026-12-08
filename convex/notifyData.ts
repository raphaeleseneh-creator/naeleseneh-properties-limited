import { v } from "convex/values";
import { internalQuery } from "./_generated/server";

// Internal only: not callable from the browser.
export const getForEmail = internalQuery({
  args: { listingId: v.id("listings") },
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id("listings"),
      _creationTime: v.number(),
      submitterRole: v.union(v.literal("owner"), v.literal("realtor")),
      submitterName: v.string(),
      submitterEmail: v.string(),
      submitterPhone: v.string(),
      agencyName: v.optional(v.string()),
      ownerUserId: v.optional(v.id("users")),
      attributionName: v.optional(v.string()),
      attributionCompany: v.optional(v.string()),
      attributionPhone: v.optional(v.string()),
      referenceCode: v.optional(v.string()),
      slug: v.optional(v.string()),
      title: v.string(),
      summary: v.string(),
      description: v.string(),
      transactionType: v.union(v.literal("sale"), v.literal("rent"), v.literal("lease")),
      category: v.union(v.literal("land"), v.literal("residential"), v.literal("commercial")),
      area: v.string(), city: v.string(), state: v.string(),
      priceNumeric: v.number(), priceDisplay: v.string(), priceCadence: v.optional(v.string()),
      availability: v.union(v.literal("Available"), v.literal("Under Offer"), v.literal("Sold"), v.literal("Rented"), v.literal("Leased")),
      landSize: v.string(), titleDocument: v.string(), bedrooms: v.optional(v.number()), bathrooms: v.optional(v.number()),
      features: v.array(v.string()), photoStorageIds: v.array(v.id("_storage")), authorizationConfirmedAt: v.number(),
      moderationStatus: v.union(v.literal("pending_review"), v.literal("approved"), v.literal("rejected"), v.literal("changes_requested")),
      featured: v.boolean(), reviewNotes: v.optional(v.string()), reviewedBy: v.optional(v.string()), reviewedAt: v.optional(v.number()), updatedAt: v.number(),
    }),
  ),
  handler: async (ctx, { listingId }) => ctx.db.get(listingId),
});

export const getEnquiry = internalQuery({
  args: { enquiryId: v.id("enquiries") },
  returns: v.union(
    v.null(),
    v.object({
      reference: v.string(),
      type: v.string(),
      name: v.string(),
      email: v.string(),
      phone: v.string(),
      message: v.string(),
      propertyRef: v.optional(v.string()),
      propertyTitle: v.optional(v.string()),
      preferredWindow: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { enquiryId }) => {
    const row = await ctx.db.get(enquiryId);
    if (!row) return null;
    return {
      reference: row.reference,
      type: row.type,
      name: row.name,
      email: row.email,
      phone: row.phone,
      message: row.message,
      propertyRef: row.propertyRef,
      propertyTitle: row.propertyTitle,
      preferredWindow: row.preferredWindow,
    };
  },
});
