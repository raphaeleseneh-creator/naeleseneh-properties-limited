import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const columnMapping = v.object({
  landlordId: v.string(), landlordName: v.string(), tenantId: v.string(), tenantName: v.string(),
  email: v.string(), whatsapp: v.string(), property: v.string(), amount: v.string(),
  dueDate: v.string(), startDate: v.string(), endDate: v.string(), paymentStatus: v.string(),
});
export const settingsFields = {
  officeEmail: v.string(), sendTime: v.string(), remindersEnabled: v.boolean(),
  emailSubject: v.string(), emailBody: v.string(), officeSubject: v.string(), officeBody: v.string(),
  whatsappTemplate: v.string(), whatsappLanguage: v.string(), sheetId: v.string(), sheetRange: v.string(),
  syncEnabled: v.boolean(), columnMapping,
};
export const rentTables = {
  rentLandlords: defineTable({ name: v.string(), email: v.string(), phone: v.string(), notes: v.string(),
    archived: v.boolean(), updatedAt: v.number(), externalKey: v.optional(v.string()), localModified: v.optional(v.boolean()),
  }).index('by_external', ['externalKey']),
  rentTenants: defineTable({ name: v.string(), email: v.string(), whatsapp: v.string(), property: v.string(),
    landlordId: v.id('rentLandlords'), startDate: v.string(), endDate: v.string(), notes: v.string(),
    archived: v.boolean(), updatedAt: v.number(), externalKey: v.optional(v.string()),
    sheetHash: v.optional(v.string()), localModified: v.optional(v.boolean()),
  }).index('by_landlord', ['landlordId']).index('by_external', ['externalKey']).index('by_email', ['email']),
  rentPeriods: defineTable({ tenantId: v.id('rentTenants'), dueDate: v.string(), amount: v.number(),
    status: v.union(v.literal('unpaid'), v.literal('paid')), updatedAt: v.number(), localModified: v.optional(v.boolean()),
  }).index('by_tenant_due', ['tenantId', 'dueDate']).index('by_status_due', ['status', 'dueDate']),
  rentPayments: defineTable({ periodId: v.id('rentPeriods'), tenantId: v.id('rentTenants'), amount: v.number(),
    paymentDate: v.string(), recordedBy: v.id('users'),
  }).index('by_period', ['periodId']),
  rentReminders: defineTable({ periodId: v.id('rentPeriods'), stage: v.string(), channel: v.string(), scheduledDate: v.string(),
    status: v.string(), attemptedAt: v.optional(v.number()), error: v.optional(v.string()), providerId: v.optional(v.string()),
    attempt: v.number(), updatedAt: v.number(),
  }).index('by_period_stage_channel', ['periodId', 'stage', 'channel']).index('by_status', ['status']),
  rentReminderAttempts: defineTable({ reminderId: v.id('rentReminders'), attempt: v.number(), status: v.string(),
    attemptedAt: v.number(), completedAt: v.optional(v.number()), error: v.optional(v.string()), providerId: v.optional(v.string()),
  }).index('by_reminder', ['reminderId']),
  rentSettings: defineTable({ ...settingsFields, updatedAt: v.number(), updatedBy: v.id('users'),
    lastSyncedAt: v.optional(v.number()), syncError: v.optional(v.string()), syncRunningAt: v.optional(v.number()),
    syncToken: v.optional(v.string()), syncSummary: v.optional(v.string()),
  }),
  rentSyncIssues: defineTable({ rowNumber: v.number(), message: v.string(), status: v.union(v.literal('open'), v.literal('resolved')),
    createdAt: v.number(), sheetId: v.string(), key: v.string(), rowHash: v.optional(v.string()),
  }).index('by_key_status', ['key', 'status']),
};
