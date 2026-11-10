import {
  type AuthErrorCode,
  loginRequestSchema,
  registerRequestSchema,
  resetPasswordRequestSchema,
} from '@pa/domain';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { UserScope } from '../../platform/scope.ts';
import type { Identity, IssuedSession } from './service.ts';

export const SESSION_COOKIE = 'pa_session';

const STATUS: Record<AuthErrorCode, number> = {
  invalid_request: 400,
  identifier_invalid: 400,
  invite_invalid: 400,
  invite_full: 403,
  identifier_taken: 409,
  invalid_credentials: 401,
  reset_invalid: 400,
  rate_limited: 429,
  unauthenticated: 401,
};

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireUser; the only source of user identity for route handlers (F01). */
    userScope?: UserScope;
  }
}

export interface IdentityRouteDeps {
  readonly identity: Identity;
  readonly cookieSecure: boolean;
}

function sendError(reply: FastifyReply, error: AuthErrorCode) {
  return reply.code(STATUS[error]).send({ error });
}

/**
 * preHandler for every route that touches user data. user_id comes only from the
 * server-side session behind the cookie, never from the body, query or headers.
 */
export function requireUser(identity: Identity) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const scope = await identity.authenticate(req.cookies[SESSION_COOKIE]);
    if (!scope) return sendError(reply, 'unauthenticated');
    req.userScope = scope;
  };
}

/** Narrow helper for handlers behind requireUser. */
export function scopeOf(req: FastifyRequest): UserScope {
  if (!req.userScope) throw new Error('route is missing the requireUser preHandler');
  return req.userScope;
}

export function registerIdentityRoutes(app: FastifyInstance, deps: IdentityRouteDeps): void {
  const { identity } = deps;
  const setSessionCookie = (reply: FastifyReply, session: IssuedSession) =>
    reply.setCookie(SESSION_COOKIE, session.token, {
      httpOnly: true,
      secure: deps.cookieSecure,
      sameSite: 'lax',
      path: '/',
      expires: session.expiresAt,
    });

  app.post('/auth/register', async (req, reply) => {
    const body = registerRequestSchema.safeParse(req.body);
    if (!body.success) return sendError(reply, 'invalid_request');
    const result = await identity.register(body.data, req.ip);
    if (!result.ok) return sendError(reply, result.error);
    setSessionCookie(reply, result.value);
    return reply.code(201).send({ ok: true });
  });

  app.post('/auth/login', async (req, reply) => {
    const body = loginRequestSchema.safeParse(req.body);
    if (!body.success) return sendError(reply, 'invalid_request');
    const result = await identity.login(body.data.loginIdentifier, body.data.password, req.ip);
    if (!result.ok) return sendError(reply, result.error);
    setSessionCookie(reply, result.value);
    return reply.send({ ok: true });
  });

  app.post('/auth/logout', { preHandler: requireUser(identity) }, async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await identity.logout(scopeOf(req), token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.code(204).send();
  });

  app.post('/auth/reset', async (req, reply) => {
    const body = resetPasswordRequestSchema.safeParse(req.body);
    if (!body.success) return sendError(reply, 'invalid_request');
    const result = await identity.resetPassword(body.data.token, body.data.newPassword, req.ip);
    if (!result.ok) return sendError(reply, result.error);
    return reply.send({ ok: true });
  });

  app.get('/me', { preHandler: requireUser(identity) }, async (req, reply) => {
    const me = await identity.me(scopeOf(req));
    if (!me) return sendError(reply, 'unauthenticated');
    return reply.send(me);
  });
}
