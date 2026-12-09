import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { rentTables } from './rentModel';

export const moderationStatus = v.union(
  v.literal("pending_review"),
  v.literal("approved"),
  v.literal("rejected"),
  v.literal("changes_requested")
);

// Account roles are NEVER taken from client input. New accounts are always
// role "none" + approvalStatus "pending" (see convex/auth.ts). Only staff
// (convex/roles.ts) or the CLI-only bootstrap can change them.
export const roleValidator = v.union(
  v.literal("none"),
  v.literal("realtor"),
  v.literal("staff")
);
export const approvalValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
  v.literal("suspended")
);
export const availabilityValidator = v.union(
  v.literal("Available"),
  v.literal("Under Offer"),
  v.literal("Sold"),
  v.literal("Rented"),
  v.literal("Leased")
);

export const enquiryTypeValidator = v.union(
  v.literal("General Enquiry"),
  v.literal("Property Enquiry"),
  v.literal("Inspection Request")
);
export const enquiryStatusValidator = v.union(
  v.literal("new"),
  v.literal("contacted"),
  v.literal("inspection_scheduled"),
  v.literal("closed")
);

export default defineSchema({
  ...rentTables,
  // App profile and authorization state. Convex Auth credentials, sessions,
  // verified-email challenges and password data live in isolated components.
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    role: roleValidator,
    isDeveloper: v.optional(v.boolean()),
    approvalStatus: approvalValidator,
    agencyName: v.optional(v.string()),
    // Realtors only: posts allowed per calendar month. Unset means no limit.
    monthlyPostLimit: v.optional(v.number()),
    approvedBy: v.optional(v.id("users")),
    approvedAt: v.optional(v.number()),
  })
    .index("email", ["email"])
    .index("by_role", ["role"])
    .index("by_developer", ["isDeveloper"])
    .index("by_approval_status", ["approvalStatus"]),

  // Staff-created invitations. Applied only after the invited email is verified.
  invites: defineTable({
    email: v.string(),
    role: v.union(v.literal("realtor"), v.literal("staff")),
    invitedBy: v.id("users"),
    createdAt: v.number(),
    claimedAt: v.optional(v.number()),
  }).index("by_email", ["email"]),

  // Posts made by each realtor per month. Kept apart from listings so that
  // deleting a listing does not give the post back.
  postUsage: defineTable({
    userId: v.id("users"),
    month: v.string(),
    count: v.number(),
  }).index("by_user_and_month", ["userId", "month"]),

  // Messages sent from the website's enquiry forms. Staff-only to read.
  enquiries: defineTable({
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
  })
    .index("by_status", ["status"])
    .index("by_email", ["email"])
    .index("by_property_ref", ["propertyRef"]),

  // One table for submissions and public listings. Only rows with
  // moderationStatus === "approved" are ever returned to the public.
  listings: defineTable({
    // Submitter (private - never returned by public queries)
    submitterRole: v.union(v.literal("owner"), v.literal("realtor")),
    submitterName: v.string(),
    submitterEmail: v.string(),
    submitterPhone: v.string(),
    agencyName: v.optional(v.string()),
    // Phase 3: set when an approved realtor submits while signed in
    ownerUserId: v.optional(v.id("users")),
    attributionName: v.optional(v.string()),
    attributionCompany: v.optional(v.string()),
    attributionPhone: v.optional(v.string()),

    // Property (mirrors src/types/realEstate.ts PropertyListing)
    referenceCode: v.optional(v.string()),
    slug: v.optional(v.string()),
    title: v.string(),
    summary: v.string(),
    description: v.string(),
    transactionType: v.union(v.literal("sale"), v.literal("rent"), v.literal("lease")),
    category: v.union(v.literal("land"), v.literal("residential"), v.literal("commercial")),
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
    photoStorageIds: v.array(v.id("_storage")),
    authorizationConfirmedAt: v.number(),

    // Moderation
    moderationStatus,
    featured: v.boolean(),
    reviewNotes: v.optional(v.string()),
    reviewedBy: v.optional(v.string()),
    reviewedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_status", ["moderationStatus", "updatedAt"])
    .index("by_slug", ["slug"])
    .index("by_owner", ["ownerUserId"])
    .index("by_owner_and_status", ["ownerUserId", "moderationStatus"])
    .index("by_submitter_email", ["submitterEmail", "updatedAt"]),
});
