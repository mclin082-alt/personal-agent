// Public entry point of the identity module (F01, F12; ADR 0013, ADR 0015).
// Other modules protect their routes with requireUser and read the scope with scopeOf.

export { scopeForTrustedJob } from './job-scope.ts';
export { DEFAULT_RATE_LIMITS, type IdentityRateLimits, type RateLimitRule } from './rate-limit.ts';
export {
  type IdentityRouteDeps,
  registerIdentityRoutes,
  requireUser,
  SESSION_COOKIE,
  scopeOf,
} from './routes.ts';
export {
  createIdentity,
  createInviteCodes,
  createResetToken,
  type Identity,
  type IdentityOptions,
} from './service.ts';
export { createIdentitySystemRepo, type IdentitySystemRepo } from './system-repo.ts';
