import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { env, internalMutation } from "./_generated/server";

// Delivery for account emails (verification and password reset). Gmail is used
// when GMAIL_USER and GMAIL_APP_PASSWORD are set, because it can reach any
// address without owning a domain. Otherwise the message goes to Resend.
export const sendEmail = internalMutation({
  args: {
    options: v.any(),
    from: v.string(),
    to: v.array(v.string()),
    subject: v.optional(v.string()),
    text: v.optional(v.string()),
  },
  returns: v.string(),
  handler: async (ctx, args): Promise<string> => {
    if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) {
      await ctx.scheduler.runAfter(0, internal.mailerNode.sendWithGmail, {
        to: args.to,
        subject: args.subject ?? "",
        text: args.text ?? "",
      });
      return "gmail";
    }
    return await ctx.runMutation(components.resend.lib.sendEmail, args);
  },
});
