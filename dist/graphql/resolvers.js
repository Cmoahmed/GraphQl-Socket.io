import { defaultFieldResolver } from 'graphql';
import { z } from 'zod';
import { AppError } from '../errors/app-error.js';
import { commentContentLimit } from '../models/comment.js';
import { postContentLimit } from '../models/post.js';
import * as users from '../modules/users/service.js';
import { idInput, profileInput } from '../modules/users/validation.js';
import * as posts from '../modules/posts/service.js';
import { react, reactionCounts } from '../modules/posts/reactions.js';
import * as comments from '../modules/comments/service.js';
import * as notifications from '../modules/notifications/service.js';
import { history } from '../modules/chat/service.js';
const id = (value) => idInput.parse(value).toLowerCase();
const postText = z.string().trim().min(1).max(postContentLimit);
const commentText = z.string().trim().min(1).max(commentContentLimit);
const pagination = z.object({
    page: z.number().int().min(1).max(1000).default(1),
    limit: z.number().int().min(1).max(50).default(20),
});
export const resolveField = async (source, args, context, info) => {
    const viewer = context.userId;
    if (!viewer)
        throw new AppError(401, 'Authentication required');
    const field = info.fieldName;
    const { page, limit } = pagination.parse(args);
    const skip = (page - 1) * limit;
    switch (field) {
        // Question 2 - Profile and post resolvers
        case 'me': return users.getProfile(viewer, viewer);
        case 'profile': return users.getProfile(viewer, id(args.userId));
        case 'updateProfile':
            context.users.delete(viewer);
            return users.updateProfile(viewer, profileInput.parse(args.input));
        case 'timeline': return (await posts.listFeed(viewer, page, limit)).items;
        case 'post': return posts.getPost(viewer, id(args.postId));
        case 'createPost': return posts.createPost(viewer, postText.parse(args.content));
        case 'updatePost': return posts.updatePost(viewer, id(args.postId), postText.parse(args.content));
        case 'deletePost':
            await posts.deletePost(viewer, id(args.postId));
            return true;
        case 'react': return react(viewer, id(args.postId), args.type);
        case 'removeReaction': return react(viewer, id(args.postId));
        case 'reactions': return reactionCounts(String(source._id), viewer);
        // Question 3 - Private history
        case 'messages': return history(viewer, id(args.userId), skip, limit);
        // Question 4 - Root comments and replies share edit and delete permissions
        case 'comments': return comments.listComments(viewer, id(args.postId), null, skip, limit);
        case 'replies': {
            const parent = source ?? await comments.getComment(viewer, id(args.parentId));
            return comments.listComments(viewer, String(parent.post), parent.id, skip, limit);
        }
        case 'createComment': return comments.createComment(viewer, id(args.postId), commentText.parse(args.content));
        case 'createReply': return comments.createComment(viewer, id(args.postId), commentText.parse(args.content), id(args.parentId));
        case 'updateComment': return comments.updateComment(viewer, id(args.commentId), commentText.parse(args.content));
        case 'deleteComment':
            await comments.deleteComment(viewer, id(args.commentId));
            return true;
        // Question 5 - Recipient-scoped notification operations
        case 'notifications': return notifications.inbox(viewer, skip, limit);
        case 'unseenCount': return notifications.unseen(viewer);
        case 'markSeen': return notifications.markSeen(viewer, id(args.notificationId));
        case 'markAllSeen': return notifications.markAllSeen(viewer);
        case 'deleteNotification': return notifications.remove(viewer, id(args.notificationId));
        // Question 2 - Nested public user fields and MongoDB references
        case 'author':
        case 'sender':
        case 'receiver': {
            const key = String(source.sender_id ?? source[field]);
            if (!context.users.has(key))
                context.users.set(key, users.requireUser(key));
            return users.publicCard(await context.users.get(key));
        }
        case 'id': return String(source._id ?? source.id);
        case 'postId': return source.post?.toString();
        case 'parentId': return source.parent?.toString();
        case 'targetId': return String(source.target_id);
        case 'isSeen': return source.is_read;
        case 'createdAt': return (source.created_at ?? source.createdAt).toISOString();
        case 'updatedAt': return source.updatedAt.toISOString();
        default: return defaultFieldResolver(source, args, context, info);
    }
};
//# sourceMappingURL=resolvers.js.map