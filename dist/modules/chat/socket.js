import { Server } from 'socket.io';
import { z } from 'zod';
import { verifyAccess } from '../../middleware/auth.js';
import { AppError } from '../../errors/app-error.js';
import { Message } from '../../models/message.js';
import { idInput } from '../users/validation.js';
import { participant } from './service.js';
const target = z.object({ receiverId: idInput.toLowerCase() });
const message = target.extend({ content: z.string().trim().min(1).max(2000) });
const typing = target.extend({ isTyping: z.boolean() });
// Question 3 - Socket authentication
export function attachChat(server) {
    const io = new Server(server, { maxHttpBufferSize: 16384 });
    const counts = new Map();
    io.use(async (socket, next) => {
        const token = socket.handshake.auth?.token;
        if (typeof token !== 'string')
            return next(new Error('Authentication required'));
        try {
            const auth = await verifyAccess('Bearer ' + token);
            socket.data.userId = auth.userId;
            socket.data.expiresAt = auth.expiresAt;
            next();
        }
        catch {
            next(new Error('Authentication required'));
        }
    });
    // Question 3 - Personal rooms and first/last connection presence
    io.on('connection', socket => {
        const userId = socket.data.userId;
        const expiry = setTimeout(() => socket.disconnect(true), socket.data.expiresAt * 1000 - Date.now());
        socket.join('user:' + userId);
        const count = counts.get(userId) ?? 0;
        counts.set(userId, count + 1);
        if (!count)
            socket.broadcast.emit('user_online', { userId });
        socket.on('disconnect', () => {
            clearTimeout(expiry);
            const remaining = counts.get(userId) - 1;
            if (remaining)
                counts.set(userId, remaining);
            else {
                counts.delete(userId);
                io.emit('user_offline', { userId });
            }
        });
        // Question 3 - Private typing and save-before-delivery messaging
        for (const event of ['send_message', 'typing']) {
            socket.on(event, async (payload, callback) => {
                const ack = typeof callback === 'function' ? callback : () => undefined;
                try {
                    const input = event === 'typing' ? typing.parse(payload) : message.parse(payload);
                    await verifyAccess('Bearer ' + socket.handshake.auth.token);
                    await participant(userId, input.receiverId);
                    // A logout or password reset may have revoked a tab's session.
                    const roomName = 'user:' + input.receiverId;
                    const recipients = await io.in(roomName).fetchSockets();
                    await Promise.all(recipients.map(async (recipient) => {
                        try {
                            await verifyAccess('Bearer ' + recipient.handshake.auth.token);
                        }
                        catch {
                            recipient.disconnect(true);
                        }
                    }));
                    const room = io.to(roomName);
                    if ('isTyping' in input) {
                        room.emit('user_typing', { senderId: userId, isTyping: input.isTyping });
                        return ack({ success: true });
                    }
                    const saved = await Message.create({ sender: userId, receiver: input.receiverId, content: input.content });
                    const data = { id: saved.id, senderId: userId, ...input, createdAt: saved.createdAt };
                    room.emit('new_message', data);
                    ack({ success: true, message: data });
                }
                catch (error) {
                    ack({ success: false, error: error instanceof AppError ? error.message :
                            error instanceof z.ZodError ? 'Invalid payload' : 'Event failed' });
                }
            });
        }
    });
    return io;
}
//# sourceMappingURL=socket.js.map