import { Schema, model } from 'mongoose';
export const commentContentLimit = 1000;
// Question 4 - Root comments and nested replies
const commentSchema = new Schema({
    deleting: { type: Boolean, select: false },
    parent: { type: Schema.Types.ObjectId, ref: 'Comment', default: null, immutable: true },
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true, immutable: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    content: { type: String, required: true, trim: true, maxlength: commentContentLimit },
}, { timestamps: true, versionKey: false });
commentSchema.index({ post: 1, createdAt: 1, _id: 1 });
commentSchema.index({ parent: 1, post: 1, createdAt: 1, _id: 1 });
export const Comment = model('Comment', commentSchema);
//# sourceMappingURL=comment.js.map