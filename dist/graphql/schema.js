import { buildSchema } from 'graphql';
// Question 2 - GraphQL schema and types
export const schema = buildSchema(`
  type User { id: ID!, username: String!, displayName: String!, avatarUrl: String! }
  type Profile {
    id: ID!, username: String!, displayName: String!, avatarUrl: String!, bio: String!,
    visibility: String!, followers: Int!, following: Int!, email: String
  }
  input ProfileInput { username: String, displayName: String, bio: String, avatarUrl: String }
  enum ReactionType { LIKE LOVE HAHA WOW SAD ANGRY }
  type Reaction { type: ReactionType!, count: Int!, mine: Boolean! }
  type Post { id: ID!, content: String!, author: User!, createdAt: String!, updatedAt: String!, reactions: [Reaction!]! }
  type Comment {
    id: ID!, postId: ID!, parentId: ID, author: User!, content: String!, createdAt: String!, updatedAt: String!,
    replies(page: Int, limit: Int): [Comment!]!
  }
  type Message { id: ID!, sender: User!, receiver: User!, content: String!, createdAt: String! }
  type Notification { id: ID!, sender: User!, type: String!, postId: ID, targetId: ID!, isSeen: Boolean!, createdAt: String! }

  type Query {
    me: Profile!
    profile(userId: ID!): Profile!
    timeline(page: Int, limit: Int): [Post!]!
    post(postId: ID!): Post!
    comments(postId: ID!, page: Int, limit: Int): [Comment!]!
    replies(parentId: ID!, page: Int, limit: Int): [Comment!]!
    messages(userId: ID!, page: Int, limit: Int): [Message!]!
    notifications(page: Int, limit: Int): [Notification!]!
    unseenCount: Int!
  }
  type Mutation {
    updateProfile(input: ProfileInput!): Profile!
    createPost(content: String!): Post!
    updatePost(postId: ID!, content: String!): Post!
    deletePost(postId: ID!): Boolean!
    react(postId: ID!, type: ReactionType!): [Reaction!]!
    removeReaction(postId: ID!): [Reaction!]!
    createComment(postId: ID!, content: String!): Comment!
    createReply(postId: ID!, parentId: ID!, content: String!): Comment!
    updateComment(commentId: ID!, content: String!): Comment!
    deleteComment(commentId: ID!): Boolean!
    markSeen(notificationId: ID!): Notification!
    markAllSeen: Int!
    deleteNotification(notificationId: ID!): Boolean!
  }
`);
//# sourceMappingURL=schema.js.map