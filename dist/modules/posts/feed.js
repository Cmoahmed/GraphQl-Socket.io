import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { send } from '../../utils/response.js';
import { listFeed } from './service.js';
// Assignment 3 - Requirement 1: Feed Integration
const pagination = z.strictObject({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const feedRoutes = Router().get('/', authenticate, async (req, res) => {
    const { page, limit } = pagination.parse(req.query);
    send(res, await listFeed(req.auth.userId, page, limit));
});
//# sourceMappingURL=feed.js.map