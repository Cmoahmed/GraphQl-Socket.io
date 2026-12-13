import { Message } from '../../models/message.js';
import { requireUser } from '../users/service.js';
import { AppError } from '../../errors/app-error.js';
// Question 3 - Validate the other participant
export async function participant(viewer, other) {
    if (viewer === other)
        throw new AppError(400, 'Choose another user');
    await requireUser(other);
}
// Question 3 - Both directions, always anchored to the viewer
export async function history(viewer, other, skip, limit) {
    await participant(viewer, other);
    return Message.find({ $or: [{ sender: viewer, receiver: other }, { sender: other, receiver: viewer }] })
        .sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit);
}
//# sourceMappingURL=service.js.map