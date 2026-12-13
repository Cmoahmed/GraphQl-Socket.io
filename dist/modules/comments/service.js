import { AppError } from '../../errors/app-error.js';
import { Comment } from '../../models/comment.js';
import { Notification } from '../../models/notification.js';
import { getPost, requirePost } from '../posts/service.js';
const active = { deleting: { $ne: true } };
async function requireComment(commentId, allowRetry = false) {
    const comment = await Comment.findOne({ _id: commentId, ...(allowRetry ? {} : active) });
    if (!comment)
        throw new AppError(404, 'Comment not found');
    return comment;
}
// Assignment 2 - Question 6: Create Comment
// Question 4 - Create comment or reply
export async function createComment(author, postId, content, parentId) {
    const post = await getPost(author, postId);
    const parent = parentId ? await requireComment(parentId) : null;
    if (parent && !parent.post.equals(post._id))
        throw new AppError(400, 'Parent belongs to another post');
    const comment = await Comment.create({ author, post: postId, content, parent: parentId });
    // If post cleanup raced with the insert, remove the late comment.
    try {
        // Question 5 - Notify only the direct owner
        const recipient = parent?.author ?? post.author;
        if (!recipient.equals(author))
            await Notification.create({
                recipient_id: recipient, sender_id: author, post: postId, target_id: comment._id,
                type: parent ? 'new_reply' : 'new_comment',
            });
        await requirePost(postId);
        if (parentId)
            await requireComment(parentId);
    }
    catch (error) {
        await removeTree(comment.id);
        throw error;
    }
    return comment;
}
// Assignment 2 - Question 7: Get Post Comments
// Question 4 - Read one level at a time
export async function listComments(viewer, postId, parent = null, skip = 0, limit = 0) {
    await getPost(viewer, postId);
    return Comment.find({ post: postId, parent, ...active }).sort({ createdAt: 1, _id: 1 }).skip(skip).limit(limit);
}
// Assignment 2 - Question 8: Get Single Comment
export async function getComment(viewer, commentId) {
    const comment = await requireComment(commentId);
    await getPost(viewer, comment.post.toString());
    return comment;
}
// Assignment 2 - Question 9: Update Comment
// Question 4 - Author-only content update
export async function updateComment(author, commentId, content) {
    const comment = await requireComment(commentId);
    if (comment.author.toString() !== author)
        throw new AppError(403, 'Only the comment author can update this comment');
    await requirePost(comment.post.toString());
    const updated = await Comment.findOneAndUpdate({ _id: commentId, author, ...active }, { $set: { content } }, { returnDocument: 'after', runValidators: true });
    if (!updated)
        throw new AppError(404, 'Comment not found');
    return updated;
}
// Assignment 2 - Question 10: Delete Comment
export async function deleteComment(viewer, commentId) {
    const comment = await requireComment(commentId, true);
    const post = await requirePost(comment.post.toString());
    if (comment.author.toString() !== viewer && post.author.toString() !== viewer) {
        throw new AppError(403, 'Only the comment author or post owner can delete this comment');
    }
    await removeTree(commentId);
}
// Question 4 - Block new replies and keep the root available for retries
async function removeTree(root) {
    let ids = [root];
    const levels = [];
    while (ids.length) {
        levels.push(ids);
        await Comment.updateMany({ _id: { $in: ids } }, { deleting: true });
        ids = (await Comment.find({ parent: { $in: ids } }).select('_id')).map(c => c.id);
    }
    for (const level of levels.reverse()) {
        // Question 5 - Remove related notifications at every depth
        await Notification.deleteMany({ target_id: { $in: level }, type: { $in: ['new_comment', 'new_reply'] } });
        await Comment.deleteMany({ _id: { $in: level } });
    }
}
//# sourceMappingURL=service.js.map