import type { RequestHandler } from 'express';
import { graphql, type GraphQLError } from 'graphql';
import { z } from 'zod';
import { verifyAccess } from '../middleware/auth.js';
import { AppError } from '../errors/app-error.js';
import { schema } from './schema.js';
import { resolveField } from './resolvers.js';

// Question 2 - Safe GraphQL error codes
function format(error: GraphQLError) {
  const cause = error.originalError;
  if (cause instanceof AppError && cause.status < 500) {
    const codes: Record<number, string> = { 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND' };
    return { message: cause.message, path: error.path, extensions: { code: codes[cause.status] ?? 'BAD_USER_INPUT' } };
  }
  if (cause instanceof z.ZodError || (cause && 'code' in cause && cause.code === 11000))
    return { message: 'Invalid or duplicate input', path: error.path, extensions: { code: 'BAD_USER_INPUT' } };
  if (!error.path) return { ...error.toJSON(), extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } };
  return { message: 'Operation failed', path: error.path, extensions: { code: 'INTERNAL_SERVER_ERROR' } };
}

// Question 2 - Global authentication and context
export const graph: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const auth = await verifyAccess(req.headers.authorization).catch(() => null);
  if (!auth) return res.status(401).json({ errors: [{ message: 'Authentication required', extensions: { code: 'UNAUTHENTICATED' } }] });
  const input = z.object({ query: z.string(), operationName: z.string().nullish(), variables: z.record(z.string(), z.unknown()).nullish() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ errors: [{ message: 'Invalid GraphQL request', extensions: { code: 'BAD_USER_INPUT' } }] });
  const { query, variables, operationName } = input.data;
  const result = await graphql({ schema, source: query, variableValues: variables, operationName,
    contextValue: { userId: auth.userId, users: new Map() }, fieldResolver: resolveField });
  res.json({ ...result, errors: result.errors?.map(format) });
};
