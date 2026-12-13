import { Types } from 'mongoose';
import { Post } from '../../models/post.js';
import { getPost } from './service.js';
import { AppError } from '../../errors/app-error.js';
// Question 2 - Replace one user's reaction atomically, or remove it
export async function react(viewer, postId, type) {
    await getPost(viewer, postId);
    const user = new Types.ObjectId(viewer);
    const others = { $filter: { input: { $ifNull: ['$reactions', []] }, as: 'r', cond: { $ne: ['$$r.user', user] } } };
    const result = await Post.collection.updateOne({ _id: new Types.ObjectId(postId), deleting: { $ne: true } }, [{ $set: { reactions: type ? { $concatArrays: [others, [{ user, type }]] } : others } }]);
    if (!result.matchedCount)
        throw new AppError(404, 'Post not found');
    return reactionCounts(postId, viewer);
}
// Question 2 - Return counts without exposing other voters
export function reactionCounts(postId, viewer) {
    return Post.aggregate([
        { $match: { _id: new Types.ObjectId(postId) } },
        { $unwind: '$reactions' },
        { $group: { _id: '$reactions.type', count: { $sum: 1 },
                mine: { $max: { $eq: ['$reactions.user', new Types.ObjectId(viewer)] } } } },
        { $sort: { _id: 1 } }, { $project: { type: '$_id', count: 1, mine: 1 } },
    ]).exec();
}
//# sourceMappingURL=reactions.js.map