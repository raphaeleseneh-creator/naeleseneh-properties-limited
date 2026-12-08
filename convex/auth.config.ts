import { convexAuthProvider } from "@convex-dev/auth/server";
import type { AuthConfig } from "convex/server";

// Convex Auth 2 signs tokens through its auth component. Its issuer, audience,
// signing algorithm and JWKS must match the provider used to validate sessions.
export default {
  providers: [convexAuthProvider()],
} satisfies AuthConfig;
