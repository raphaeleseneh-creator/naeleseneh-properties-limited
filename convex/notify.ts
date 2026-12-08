"use node";
import { v } from "convex/values";
import { internalAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";

// Emails the office about new website activity. Needs NOTIFY_TO_EMAIL plus a
// sender: Gmail (GMAIL_USER, GMAIL_APP_PASSWORD) or Resend (RESEND_API_KEY,
// SENDER_EMAIL). Without them nothing is sent; the record is still saved and
// shows in the staff dashboard.
async function tellOffice(ctx: ActionCtx, subject: string, lines: Array<string | undefined>) {
  const to = process.env.NOTIFY_TO_EMAIL;
  if (!to) return;
  const text = lines.filter((line) => line !== undefined).join("\n");
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    await ctx.runAction(internal.mailerNode.sendWithGmail, { to: [to], subject, text });
    return;
  }
  const key = process.env.RESEND_API_KEY;
  const from = process.env.SENDER_EMAIL;
  if (!key || !from || from.endsWith("@resend.dev")) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
}

export const newSubmission = internalAction({
  args: { listingId: v.id("listings") },
  returns: v.null(),
  handler: async (ctx, { listingId }) => {
    const row = await ctx.runQuery(internal.notifyData.getForEmail, { listingId });
    if (!row) return null;
    await tellOffice(ctx, `New listing submission: ${row.title}`, [
      `From: ${row.submitterName} (${row.submitterRole})`,
      `Email: ${row.submitterEmail}`,
      `Phone: ${row.submitterPhone}`,
      row.agencyName ? `Agency: ${row.agencyName}` : undefined,
      `Property: ${row.title} - ${row.area}, ${row.city}`,
      `Price: ${row.priceDisplay}`,
      "",
      "Review it in the staff dashboard.",
    ]);
    return null;
  },
});

export const newEnquiry = internalAction({
  args: { enquiryId: v.id("enquiries") },
  returns: v.null(),
  handler: async (ctx, { enquiryId }) => {
    const row = await ctx.runQuery(internal.notifyData.getEnquiry, { enquiryId });
    if (!row) return null;
    await tellOffice(ctx, `${row.type} ${row.reference}${row.propertyRef ? ` (${row.propertyRef})` : ""}`, [
      `Name: ${row.name}`,
      `Phone: ${row.phone}`,
      `Email: ${row.email}`,
      row.propertyTitle ? `Property: ${row.propertyTitle}${row.propertyRef ? ` (${row.propertyRef})` : ""}` : undefined,
      row.preferredWindow ? `Preferred time: ${row.preferredWindow}` : undefined,
      "",
      row.message,
      "",
      "Open the Enquiries page in the staff dashboard to follow up.",
    ]);
    return null;
  },
});
