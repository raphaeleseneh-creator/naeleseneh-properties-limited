"use node";
import { v } from "convex/values";
import nodemailer from "nodemailer";
import { internalAction } from "./_generated/server";

export const sendWithGmail = internalAction({
  args: { to: v.array(v.string()), subject: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (_ctx, args) => {
    const user = process.env.GMAIL_USER;
    // Google displays app passwords in groups separated by spaces.
    const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
    if (!user || !pass) throw new Error("Gmail sending is not configured");
    const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
    await transport.sendMail({
      from: { name: process.env.SENDER_NAME ?? "Naeleseneh Properties", address: user },
      to: args.to,
      subject: args.subject,
      text: args.text,
    });
    return null;
  },
});
