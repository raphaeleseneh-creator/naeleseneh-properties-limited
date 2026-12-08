/// <reference types="vite/client" />
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { registerEmail } from "@convex-dev/auth/components/email/test";
import { registerPassword } from "@convex-dev/auth/components/password/test";
import { registerGoogleOauth } from "@convex-dev/auth/components/google/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { sha256Hex } from "../node_modules/@convex-dev/auth/src/lib/crypto";
import { encryptTicketPayload } from "../node_modules/@convex-dev/auth/src/lib/oauth/crypto";
import { api, components } from "../convex/_generated/api";
import schema from "../convex/schema";
import { decodeJwt, decodeProtectedHeader } from "jose";

// The library's WASM hashing cannot load under the test runner. Stand in for it;
// password strength is the library's job and is not what these tests check.
vi.mock("password-hash-wasm/argon2id", () => ({
  hashPassword: async (value: string) => `hashed:${value}`,
  verifyPassword: async (value: string, hash: string) => hash === `hashed:${value}`,
}));

Object.assign(process.env, {
  SITE_URL: "http://localhost:3000",
  CONVEX_SITE_URL: "https://test.convex.site/oauth/google",
  CONVEX_CLOUD_URL: "https://test.convex.cloud",
  BOOTSTRAP_ADMIN_EMAIL: "owner@example.com",
  AUTH_GOOGLE_CLIENT_ID: "test.apps.googleusercontent.com",
  AUTH_GOOGLE_CLIENT_SECRET: "test-secret",
  CLIENT_ID: "test.apps.googleusercontent.com",
  CLIENT_SECRET: "test-secret",
  GMAIL_USER: "sender@example.com",
  GMAIL_APP_PASSWORD: "aaaa bbbb cccc dddd",
});

const modules = import.meta.glob("../convex/**/*.*s");
const password = "correct horse battery staple";
let ticketNumber = 0;
let visitor = 0;

// Hold scheduled jobs (the outgoing email) so they can be read, not sent.
beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "setInterval"] }); });
afterEach(() => { vi.useRealTimers(); });

function setup() {
  const t = convexTest(schema, modules);
  registerCore(t); registerEmail(t); registerPassword(t); registerGoogleOauth(t);
  return t.withRequestMetadata({ ip: `10.0.0.${(visitor++ % 250) + 1}` });
}
type T = ReturnType<typeof setup>;

async function emailAccount(t: T, email: string) {
  const started: any = await t.mutation(api.auth.signUpWithEmailPassword, { email, password });
  expect(started.success).toBe(true);
  const jobs: any[] = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const mail = jobs.map((job) => job.args[0]).filter((args) => args?.to?.includes?.(email)).pop();
  const link = mail.text.match(/http:\/\/localhost:3000\/verify-email\S+/)[0];
  const done: any = await t.mutation(api.auth.completeSignUpWithEmailPassword, {
    emailCode: new URL(link).searchParams.get("code")!, browserSecret: started.browserSecret,
  });
  expect(done.status).toBe("complete");
  return t.withIdentity(sessionIdentity(done.tokens));
}

async function googleSession(t: T, email: string, verified = true) {
  const { state }: any = await t.mutation(api.auth.startSignInWithGoogle, { redirectTo: "http://localhost:3000/account" });
  const code = `ticket-${ticketNumber++}`;
  const ticket = {
    stateHash: await sha256Hex(state),
    ticketCodeHash: await sha256Hex(code),
    encryptedPayload: await encryptTicketPayload(code, JSON.stringify({
      claims: { sub: `google-${email}`, email, email_verified: verified, name: "Ada Realtor" },
    })),
  };
  await t.run((ctx) => ctx.runMutation((components.authGoogle.provider as any).createTicket, ticket));
  const done: any = await t.mutation(api.auth.completeSignInWithGoogle, { code, state });
  expect(done.status).toBe("complete");
  const { default: authConfig } = await import('../convex/auth.config');
  const provider = authConfig.providers[0];
  if (!("issuer" in provider)) throw new Error("Component JWT provider is required");
  const claims = decodeJwt(done.tokens.accessToken);
  expect(claims.aud).toBe(provider.applicationID);
  expect(claims.iss).toBe(provider.issuer);
  expect(decodeProtectedHeader(done.tokens.accessToken).alg).toBe(provider.algorithm);
  return { client: t.withIdentity(sessionIdentity(done.tokens)), tokens: done.tokens };
}

async function googleAccount(t: T, email: string, verified = true) {
  return (await googleSession(t, email, verified)).client;
}

async function developer(t: T) {
  const owner = await emailAccount(t, "owner@example.com");
  expect(await owner.query(api.roles.me)).toMatchObject({ isDeveloper: true, role: "staff", approvalStatus: "approved", canBootstrap: false });
  await owner.mutation(api.roles.updateProfile, { name: "Owner", phone: "08000000000" });
  return owner;
}

async function realtor(t: T, owner: any, email: string) {
  await owner.mutation(api.roles.invite, { email, role: "realtor" });
  const person = await googleAccount(t, email);
  expect(await person.query(api.roles.me)).toMatchObject({ role: "realtor", approvalStatus: "approved" });
  await person.mutation(api.roles.updateProfile, { name: "Ada Realtor", phone: "08011112222", agencyName: "Ada Homes" });
  return person;
}

const property = {
  title: "Three bedroom flat", description: "A bright three bedroom flat close to the main road.",
  transactionType: "rent" as const, category: "residential" as const, area: "Ikota", city: "Lekki", state: "Lagos",
  priceNumeric: 2500000, landSize: "120 sqm", titleDocument: "C of O", features: [], photoStorageIds: [], termsAccepted: true,
};

describe("accounts", () => {
  test("any email can sign up; it gets a basic account only", async () => {
    const t = setup();
    const buyer = await emailAccount(t, "buyer@yahoo.com");
    expect(await buyer.query(api.roles.me)).toMatchObject({
      email: "buyer@yahoo.com", role: "none", hasPassword: true, canBootstrap: false,
    });
    await expect(buyer.mutation(api.listings.submit, property)).rejects.toThrow(/Not authorized/);
    await expect(buyer.mutation(api.listings.generateUploadUrl, {})).rejects.toThrow(/Not authorized/);
    await expect(buyer.query(api.roles.listUsers)).rejects.toThrow(/Not authorized/);
    await expect(buyer.mutation(api.roles.bootstrapFirstStaff)).rejects.toThrow(/not the configured/);
  });

  test("Google sign-in creates one account and returns to it", async () => {
    const t = setup();
    const first = await googleAccount(t, "Seller@Gmail.com");
    const again = await googleAccount(t, "Seller@Gmail.com");
    const me = await first.query(api.roles.me);
    expect(me).toMatchObject({ email: "seller@gmail.com", role: "none", hasPassword: false });
    expect((await again.query(api.roles.me))!._id).toBe(me!._id);
    expect(await t.mutation(api.users.emailUsesGoogle, { email: "seller@gmail.com" })).toBe(true);
    expect(await t.mutation(api.users.emailUsesGoogle, { email: "nobody@gmail.com" })).toBe(false);
  });

  test("Google joins an existing password account with the same email", async () => {
    const t = setup();
    const byPassword = await emailAccount(t, "both@gmail.com");
    const byGoogle = await googleAccount(t, "both@gmail.com");
    expect((await byGoogle.query(api.roles.me))!._id).toBe((await byPassword.query(api.roles.me))!._id);
  });

  test("an unverified Google address is refused", async () => {
    const t = setup();
    await expect(googleAccount(t, "fake@example.com", false)).rejects.toThrow(/not verified/);
  });

  test("sign-in options report what is configured", async () => {
    const t = setup();
    expect(await t.query(api.users.signInOptions)).toEqual({ google: true, email: true });
  });
});

describe("realtor access and publishing", () => {
  test("an allowed email publishes straight to the site; phone stays private", async () => {
    const t = setup();
    const owner = await developer(t);
    expect(await owner.mutation(api.roles.invite, { email: "ada@gmail.com", role: "realtor" })).toEqual({ granted: false });
    expect(await owner.query(api.roles.listInvites)).toHaveLength(1);
    const ada = await googleAccount(t, "ada@gmail.com");
    await ada.mutation(api.roles.claimInvite);
    expect(await owner.query(api.roles.listInvites)).toHaveLength(0);
    await expect(ada.mutation(api.listings.submit, property)).rejects.toThrow(/Complete your name/);
    await expect(ada.mutation(api.roles.updateProfile, { name: "Ada", phone: "08011112222" })).rejects.toThrow(/agency/);
    await ada.mutation(api.roles.updateProfile, { name: "Ada Realtor", phone: "08011112222", agencyName: "Ada Homes" });

    // Typed-in attribution from a realtor is ignored.
    const posted = await ada.mutation(api.listings.submit, { ...property, attributionCompany: "Someone Else", attributionPhone: "0999" });
    expect(posted.status).toBe("approved");
    const [live] = await t.query(api.listings.listApproved);
    expect(live.attribution).toEqual({ name: "Ada Realtor", company: "Ada Homes" });
    expect(JSON.stringify(live)).not.toContain("08011112222");
    expect((await owner.query(api.listings.listForReview, {}))[0].attributionPhone).toBe("08011112222");
    expect((await ada.query(api.listings.listMine))[0].attributionPhone).toBe("08011112222");
  });

  test("a staff upload assigned to a realtor shows that realtor", async () => {
    const t = setup();
    const owner = await developer(t);
    const ada = await realtor(t, owner, "ada@gmail.com");
    const adaId = (await ada.query(api.roles.me))!._id;
    await owner.mutation(api.listings.submit, { ...property, ownerUserId: adaId, attributionName: "Owner", publishNow: true });
    const [live] = await t.query(api.listings.listApproved);
    expect(live.attribution).toEqual({ name: "Ada Realtor", company: "Ada Homes" });
    expect((await ada.query(api.roles.me))!.postsThisMonth).toBe(0);
  });

  test("the monthly limit holds, even after deleting a listing", async () => {
    const t = setup();
    const owner = await developer(t);
    const ada = await realtor(t, owner, "ada@gmail.com");
    const adaId = (await ada.query(api.roles.me))!._id;
    await owner.mutation(api.roles.setPostLimit, { userId: adaId, limit: 1 });
    const { id } = await ada.mutation(api.listings.submit, property);
    await expect(ada.mutation(api.listings.submit, property)).rejects.toThrow(/posting limit/);
    await expect(ada.mutation(api.listings.generateUploadUrl, {})).rejects.toThrow(/posting limit/);
    await ada.mutation(api.listings.remove, { id });
    await expect(ada.mutation(api.listings.submit, property)).rejects.toThrow(/posting limit/);
    await owner.mutation(api.roles.setPostLimit, { userId: adaId, limit: null });
    expect((await ada.mutation(api.listings.submit, property)).status).toBe("approved");
    await expect(ada.mutation(api.roles.setPostLimit, { userId: adaId, limit: 50 })).rejects.toThrow(/Not authorized/);
  });

  test("a realtor manages only their own listings", async () => {
    const t = setup();
    const owner = await developer(t);
    const ada = await realtor(t, owner, "ada@gmail.com");
    const ben = await realtor(t, owner, "ben@gmail.com");
    const { id } = await ada.mutation(api.listings.submit, property);
    await expect(ben.mutation(api.listings.remove, { id })).rejects.toThrow(/Not authorized/);
    await expect(ben.mutation(api.listings.setAvailability, { id, availability: "Sold" })).rejects.toThrow(/Not authorized/);
    await expect(ada.mutation(api.listings.review, { id, decision: "approved" })).rejects.toThrow(/Not authorized/);
    await ada.mutation(api.listings.setAvailability, { id, availability: "Rented" });
    await owner.mutation(api.listings.review, { id, decision: "rejected" });
    expect(await t.query(api.listings.listApproved)).toHaveLength(0);
  });

  test("an existing account gets access at once; suspension and removal stick", async () => {
    const t = setup();
    const owner = await developer(t);
    const person = await emailAccount(t, "kemi@yahoo.com");
    expect(await owner.mutation(api.roles.invite, { email: "KEMI@yahoo.com", role: "realtor" })).toEqual({ granted: true });
    const userId = (await person.query(api.roles.me))!._id;
    await person.mutation(api.roles.updateProfile, { name: "Kemi", phone: "08033334444", agencyName: "Kemi Estates" });
    await owner.mutation(api.roles.setAccess, { userId, role: "realtor", approvalStatus: "suspended" });
    await expect(person.mutation(api.listings.submit, property)).rejects.toThrow(/Not authorized/);
    expect(await person.mutation(api.roles.claimInvite)).toEqual({ claimed: false });
    await owner.mutation(api.roles.setAccess, { userId, role: "none", approvalStatus: "rejected" });
    expect(await person.mutation(api.roles.claimInvite)).toEqual({ claimed: false });
  });

  test("only the developer can create or override staff access", async () => {
    const t = setup();
    const owner = await developer(t);
    await owner.mutation(api.roles.invite, { email: "staff@gmail.com", role: "staff" });
    const staff = await googleAccount(t, "staff@gmail.com");
    await staff.mutation(api.roles.claimInvite);
    expect((await staff.query(api.roles.me))!.role).toBe("staff");
    await expect(staff.mutation(api.roles.invite, { email: "x@gmail.com", role: "staff" })).rejects.toThrow(/Only the developer/);
    await owner.mutation(api.roles.invite, { email: "later@gmail.com", role: "staff" });
    await expect(staff.mutation(api.roles.invite, { email: "later@gmail.com", role: "realtor" })).rejects.toThrow(/Only the developer/);
    await expect(staff.mutation(api.roles.invite, { email: "owner@example.com", role: "realtor" })).rejects.toThrow(/cannot be changed/);
  });
});


test("the configured developer enters admin immediately after Google sign-in", async () => {
  const t = setup();
  const owner = await googleAccount(t, "owner@example.com");
  expect(await owner.query(api.auth.isAuthenticated)).toBe(true);
  expect(await owner.query(api.roles.me)).toMatchObject({ role: "staff", isDeveloper: true, canBootstrap: false });
  expect(await owner.query(api.roles.listUsers)).toHaveLength(1);
  const again = await googleAccount(t, "owner@example.com");
  expect((await again.query(api.roles.me))!._id).toBe((await owner.query(api.roles.me))!._id);
});

test("signing in again cannot restore suspended or removed access", async () => {
  const t = setup();
  const owner = await developer(t);
  const ada = await realtor(t, owner, "ada@gmail.com");
  const userId = (await ada.query(api.roles.me))!._id;
  await owner.mutation(api.roles.setAccess, { userId, role: "realtor", approvalStatus: "suspended" });
  const suspended = await googleAccount(t, "ada@gmail.com");
  expect((await suspended.query(api.roles.me))!.approvalStatus).toBe("suspended");
  await owner.mutation(api.roles.setAccess, { userId, role: "none", approvalStatus: "rejected" });
  const removed = await googleAccount(t, "ada@gmail.com");
  expect(await removed.query(api.roles.me)).toMatchObject({ role: "none", approvalStatus: "rejected" });
});

test("a revoked inviter cannot grant access at sign-in", async () => {
  const t = setup();
  const owner = await developer(t);
  await owner.mutation(api.roles.invite, { email: "staff@gmail.com", role: "staff" });
  const staff = await googleAccount(t, "staff@gmail.com");
  await staff.mutation(api.roles.invite, { email: "later@gmail.com", role: "realtor" });
  await owner.mutation(api.roles.setAccess, { userId: (await staff.query(api.roles.me))!._id, role: "staff", approvalStatus: "suspended" });
  const later = await googleAccount(t, "later@gmail.com");
  expect((await later.query(api.roles.me))!.role).toBe("none");
});

test("a restored session retains admin access and signing out revokes it", async () => {
  const t = setup();
  const signedIn = await googleSession(t, "owner@example.com");
  const refreshed = await t.mutation(api.auth.refreshSession, { refreshToken: signedIn.tokens.refreshToken });
  expect(refreshed.kind).toBe("rotated");
  if (refreshed.kind !== "rotated") throw new Error("Session was not restored");
  const restored = t.withIdentity(sessionIdentity(refreshed.tokens));
  expect(await restored.query(api.auth.isAuthenticated)).toBe(true);
  expect(await restored.query(api.roles.me)).toMatchObject({ isDeveloper: true, role: "staff" });
  await restored.mutation(api.auth.signOut, { refreshToken: refreshed.tokens.refreshToken });
  expect(await restored.query(api.auth.isAuthenticated)).toBe(false);
  expect(await restored.query(api.roles.me)).toBeNull();
});

describe("enquiries and listing management", () => {
  const enquiry = {
    type: "Property Enquiry" as const, name: "Tunde Buyer", email: "Tunde@Example.com", phone: "0803 555 1212",
    message: "Is the flat still available?", propertyRef: "NPL-123456", propertyTitle: "Three bedroom flat",
  };

  test("visitors send enquiries that only staff can read and manage", async () => {
    const t = setup();
    const owner = await developer(t);
    const ada = await realtor(t, owner, "ada@gmail.com");
    const { reference } = await t.mutation(api.enquiries.submit, enquiry);
    expect(reference).toMatch(/^ENQ-/);
    await expect(t.mutation(api.enquiries.submit, { ...enquiry, email: "not-an-email" })).rejects.toThrow(/valid email/);
    // A filled hidden field marks a bot: it is accepted quietly and not stored.
    await t.mutation(api.enquiries.submit, { ...enquiry, website: "spam.example" });

    await expect(t.query(api.enquiries.list)).rejects.toThrow(/Not authenticated/);
    await expect(ada.query(api.enquiries.list)).rejects.toThrow(/Not authorized/);
    const [saved, ...rest] = await owner.query(api.enquiries.list);
    expect(rest).toHaveLength(0);
    expect(saved).toMatchObject({ reference, email: "tunde@example.com", status: "new", propertyRef: "NPL-123456" });

    await expect(ada.mutation(api.enquiries.update, { id: saved._id, status: "closed" })).rejects.toThrow(/Not authorized/);
    await owner.mutation(api.enquiries.update, { id: saved._id, status: "contacted", staffNotes: "Called, realtor informed" });
    expect((await owner.query(api.enquiries.list))[0]).toMatchObject({ status: "contacted", staffNotes: "Called, realtor informed", handledBy: "Owner" });
    await owner.mutation(api.enquiries.remove, { id: saved._id });
    expect(await owner.query(api.enquiries.list)).toHaveLength(0);
  });

  test("one email cannot flood the inbox", async () => {
    const t = setup();
    for (let i = 0; i < 5; i++) await t.mutation(api.enquiries.submit, enquiry);
    await expect(t.mutation(api.enquiries.submit, enquiry)).rejects.toThrow(/wait a few minutes/);
    await t.mutation(api.enquiries.submit, { ...enquiry, email: "someone.else@example.com" });
  });

  test("realtors edit their own listings without using a post; staff feature them", async () => {
    const t = setup();
    const owner = await developer(t);
    const ada = await realtor(t, owner, "ada@gmail.com");
    const ben = await realtor(t, owner, "ben@gmail.com");
    const adaId = (await ada.query(api.roles.me))!._id;
    await owner.mutation(api.roles.setPostLimit, { userId: adaId, limit: 1 });
    const { id } = await ada.mutation(api.listings.submit, property);
    const { termsAccepted: _terms, ...details } = property;
    const edit = { ...details, id, title: "Renovated three bedroom flat", priceNumeric: 3000000, keepPhotoIndexes: [] };

    await expect(ben.mutation(api.listings.update, edit)).rejects.toThrow(/Not authorized/);
    // At the monthly limit, a realtor can still upload photos for an edit.
    await ada.mutation(api.listings.generateUploadUrl, { forEdit: true });
    await ada.mutation(api.listings.update, edit);
    const [live] = await t.query(api.listings.listApproved);
    expect(live).toMatchObject({ title: "Renovated three bedroom flat", priceDisplay: "₦3,000,000", featured: false });
    expect((await ada.query(api.roles.me))!.postsThisMonth).toBe(1);

    await expect(ada.mutation(api.listings.setFeatured, { id, featured: true })).rejects.toThrow(/Not authorized/);
    await owner.mutation(api.listings.setFeatured, { id, featured: true });
    expect((await t.query(api.listings.listApproved))[0].featured).toBe(true);
    await expect(owner.mutation(api.listings.update, { ...edit, title: "x" })).rejects.toThrow(/Title is too short/);
  });
});
