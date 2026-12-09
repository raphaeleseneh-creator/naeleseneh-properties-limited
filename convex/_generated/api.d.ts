/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as crons from "../crons.js";
import type * as enquiries from "../enquiries.js";
import type * as http from "../http.js";
import type * as lib from "../lib.js";
import type * as listings from "../listings.js";
import type * as mailer from "../mailer.js";
import type * as mailerNode from "../mailerNode.js";
import type * as notify from "../notify.js";
import type * as notifyData from "../notifyData.js";
import type * as rent from "../rent.js";
import type * as rentIntegrations from "../rentIntegrations.js";
import type * as rentJobs from "../rentJobs.js";
import type * as rentModel from "../rentModel.js";
import type * as rentProviders from "../rentProviders.js";
import type * as rentRules from "../rentRules.js";
import type * as rentSync from "../rentSync.js";
import type * as roles from "../roles.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  crons: typeof crons;
  enquiries: typeof enquiries;
  http: typeof http;
  lib: typeof lib;
  listings: typeof listings;
  mailer: typeof mailer;
  mailerNode: typeof mailerNode;
  notify: typeof notify;
  notifyData: typeof notifyData;
  rent: typeof rent;
  rentIntegrations: typeof rentIntegrations;
  rentJobs: typeof rentJobs;
  rentModel: typeof rentModel;
  rentProviders: typeof rentProviders;
  rentRules: typeof rentRules;
  rentSync: typeof rentSync;
  roles: typeof roles;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authEmail: import("@convex-dev/auth/components/email/_generated/component.js").ComponentApi<"authEmail">;
  authGoogle: import("@convex-dev/auth/components/google/_generated/component.js").ComponentApi<"authGoogle">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
};
