import { Schema, model } from 'mongoose';
// Question 3 - Persistent private messages
const schema = new Schema({
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    receiver: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
}, { timestamps: true, versionKey: false });
schema.index({ sender: 1, receiver: 1, createdAt: -1, _id: -1 });
export const Message = model('Message', schema);
//# sourceMappingURL=message.js.map