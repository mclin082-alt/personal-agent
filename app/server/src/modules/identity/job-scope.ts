import { z } from 'zod';
import { type UserScope, unsafeCreateUserScope } from '../../platform/scope.ts';

const uuid = z.uuid();

/**
 * UserScope for a background job. Only for job payloads this server wrote itself, after it
 * had a scope from a session (or, from S6, a verified channel connection). Never use it for
 * ids that came from a request body, a prompt or model output.
 */
export function scopeForTrustedJob(userId: string): UserScope {
  return unsafeCreateUserScope(uuid.parse(userId));
}
