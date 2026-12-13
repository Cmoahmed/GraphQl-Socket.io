import { Schema, model } from 'mongoose';
export const postContentLimit = 2000;
// Question 2 - Embedded reactions, excluded from REST responses
export const reactionTypes = ['LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'ANGRY'];
const postSchema = new Schema({
    reactions: { type: [new Schema({
                user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
                type: { type: String, enum: reactionTypes, required: true },
            }, { _id: false })], default: undefined, select: false },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    content: { type: String, required: true, trim: true, maxlength: postContentLimit },
    deleting: { type: Boolean, select: false },
}, { timestamps: true, versionKey: false });
postSchema.index({ author: 1, createdAt: -1, _id: -1 });
export const Post = model('Post', postSchema);
//# sourceMappingURL=post.js.map