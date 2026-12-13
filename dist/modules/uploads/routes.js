import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import { authenticate } from '../../middleware/auth.js';
import { User } from '../../models/index.js';
import { send } from '../../utils/response.js';
import { canView, getProfile, requireUser } from '../users/service.js';
import { idInput } from '../users/validation.js';
import { withUpload } from './multipart.js';
const assetId = z.uuid({ version: 'v4' });
const prefix = (owner) => `assignment3/${owner}/assets/`;
const safeName = z.string().max(80).regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/);
function requireStorage(storage) {
    if (!storage)
        throw new AppError(503, 'S3 uploads are disabled or not configured');
    return storage;
}
function uploadStorage(req, storage) {
    // Inspect the media type before creating temporary files or calling S3.
    if (!req.is('multipart/form-data'))
        throw new AppError(400, 'Expected multipart/form-data with one file field');
    return requireStorage(storage);
}
async function deliver(res, object, type, filename) {
    res.set('Content-Type', type);
    if (object.length !== undefined)
        res.set('Content-Length', String(object.length));
    if (filename)
        res.attachment(filename).set('Content-Type', type);
    await pipeline(object.stream, res);
}
// Assignment 3 - Question 47: Implement Upload
// Assignment 3 - Question 51: Upload Assets
export function assetRoutes(storage) {
    const router = Router();
    router.use(authenticate);
    router.post('/', async (req, res) => {
        const store = uploadStorage(req, storage);
        const id = randomUUID();
        const key = prefix(req.auth.userId) + id;
        await withUpload(req, res, false, (path, type, controller) => store.upload(key, path, type, controller));
        send(res, { id, key }, 201);
    });
    router.get('/', async (req, res) => {
        const { cursor } = z.strictObject({ cursor: z.string().min(1).max(4096).optional() }).parse(req.query);
        const ownerPrefix = prefix(req.auth.userId);
        const result = await requireStorage(storage).list(ownerPrefix, cursor);
        send(res, { ...result, keys: result.keys.filter(key => key.startsWith(ownerPrefix)) });
    });
    // Assignment 3 - Question 55: Download File and Change File Name
    router.get('/:id', async (req, res) => {
        const id = assetId.parse(req.params.id);
        const { filename } = z.strictObject({ filename: safeName.optional() }).parse(req.query);
        const object = await requireStorage(storage).get(prefix(req.auth.userId) + id);
        await deliver(res, object, 'application/octet-stream', filename);
    });
    router.delete('/:id', async (req, res) => {
        await requireStorage(storage).remove(prefix(req.auth.userId) + assetId.parse(req.params.id));
        res.status(204).end();
    });
    return router;
}
// Assignment 3 - Question 48: Profile Picture
export function profilePictureRoutes(storage) {
    const router = Router();
    router.put('/me/profile-picture', authenticate, async (req, res) => {
        const store = uploadStorage(req, storage);
        const owner = req.auth.userId;
        const key = `assignment3/${owner}/profile/${randomUUID()}`;
        await withUpload(req, res, true, (path, type, controller) => store.upload(key, path, type, controller));
        let previous;
        try {
            previous = await User.findOneAndUpdate({ _id: owner }, { $set: { avatarKey: key } }).orFail();
        }
        catch (error) {
            // Preserve the object if a database failure left the update outcome unknown.
            const current = await User.findById(owner).catch(() => undefined);
            if (current !== undefined && current?.avatarKey !== key) {
                await store.remove(key).catch(() => console.warn('Could not clean up a failed profile picture upload', key));
            }
            throw error;
        }
        if (previous.avatarKey) {
            await store.remove(previous.avatarKey).catch(() => console.warn('Could not clean up a replaced profile picture', previous.avatarKey));
        }
        send(res, await getProfile(owner, owner));
    });
    router.get('/:id/profile-picture', authenticate, async (req, res) => {
        const user = await requireUser(idInput.parse(req.params.id));
        if (!await canView(req.auth.userId, user))
            throw new AppError(403, 'This profile is private');
        if (!user.avatarKey)
            throw new AppError(404, 'Profile picture not found');
        const object = await requireStorage(storage).get(user.avatarKey);
        const type = object.contentType;
        await deliver(res, object, type && ['image/png', 'image/jpeg', 'image/webp'].includes(type) ? type : 'application/octet-stream');
    });
    return router;
}
//# sourceMappingURL=routes.js.map