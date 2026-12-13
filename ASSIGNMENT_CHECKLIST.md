# Social backend verification checklist

Paths below are relative to the repository root. Numbers 00–08 identify folders in [the collection](postman/Social-App.postman_collection.json). The three integration tests in tests/social.test.ts are named by their first words below. The [testing guide](ASSIGNMENT_TESTING_GUIDE.md) contains the complete operation list, inputs, expected fields and setup steps.

| Question | Requirement | Implementation and symbol | Verification | Status |
|---|---|---|---|---|
| 1 | Preserve REST, connect MongoDB, initialize indexes, attach both transports | src/server.ts createServer, attachChat and model.init, src/app.ts createApp | npm.cmd run smoke, 01 REST health, local startup on 3001 | Passed |
| 1 | Environment, dependency and import compatibility | src/config/index.ts config, package.json, .env.example | npm ls, typecheck, build, normal .env boot | Passed |
| 1 | Public registration, verification and login | src/modules/auth/service.ts AuthService, src/utils/mailer.ts SmtpMailer | 00 plus temporary Mailpit and real SMTP registration, verification and login | Passed |
| 1, 2 | Shared JWT verification, expiry, revocation, existing session and user | src/middleware/auth.ts verifyAccess, src/graphql/http.ts graph | 07, tests/api.test.ts, protects GraphQL, isolates chat | Passed |
| 2 | Instructor schema topics, objects, input, required fields, enum, lists, queries and mutations | src/graphql/schema.ts schema | 01–08 and rejected passwordHash field | Passed |
| 2 | Context, global and per-field authentication, public field selection, safe error codes | src/graphql/http.ts graph and format, src/graphql/resolvers.ts resolveField | 07, 08, protects GraphQL | Passed |
| 2 | Current and permitted profiles, edit authenticated profile only | src/modules/users/service.ts getProfile, publicCard, updateProfile | 01 My profile, 02 Public profile and Update profile, private profile test | Passed |
| 2 | Post creation, update, read and deletion ownership | src/modules/posts/service.ts createPost, updatePost, getPost, deletePost | 02, 07, 08, protects GraphQL | Passed |
| 2 | Session A timeline, privacy, pagination | src/modules/posts/service.ts listFeed, src/graphql/resolvers.ts pagination | 06 Timeline, 08 Limit, tests/assignment3.test.ts | Passed |
| 2 | Session A reaction add, change, remove, duplicate prevention and pipeline counts | src/models/post.ts reactions, src/modules/posts/reactions.ts react, reactionCounts | 06, protects GraphQL concurrent votes | Passed |
| 2 | Nested users, dates, IDs, replies and reaction counts | src/graphql/resolvers.ts resolveField, request user cache | 02–06 and tests/social.test.ts | Passed |
| 3 | Handshake auth.token, socket.data.userId, personal rooms | src/modules/chat/socket.ts attachChat, io.use, socket.join | isolates chat with valid, missing, invalid and expired tokens | Passed |
| 3 | Validate receiver, content and sender identity, persist before delivery and acknowledge | src/models/message.ts Message, src/modules/chat/service.ts participant, src/modules/chat/socket.ts send_message and new_message | isolates chat with invalid, missing, whitespace, long and failed write cases | Passed |
| 3 | Both directions, offline recipients, pagination, private retrieval | src/modules/chat/service.ts history, src/graphql/resolvers.ts messages | 03, isolates chat checks saved IDs and A/B/C isolation | Passed |
| 3 | Private typing with boolean status | src/modules/chat/socket.ts typing and user_typing | isolates chat checks recipient, invalid receiver, no third-party event and message count | Passed |
| 3 | First and last connection presence and multiple tabs | src/modules/chat/socket.ts counts, user_online, user_offline | isolates chat with two B tabs and reconnect after logout | Passed |
| 4 | Self-reference, author, post, content, timestamps and indexes | src/models/comment.ts Comment | checks nested CRUD, tests/assignment2.test.ts | Passed |
| 4 | Validate main comment, reply and deeper reply, same-post parent, valid IDs and text | src/modules/comments/service.ts createComment, src/graphql/resolvers.ts createReply | 04, 08, checks nested CRUD including cross-post rejection | Passed |
| 4 | Ordered roots, immediate replies and nested authors | src/modules/comments/service.ts listComments and getComment | 04 Main comments and Direct replies | Passed |
| 4 | Only authors edit content, no reassignment | src/modules/comments/service.ts updateComment, src/modules/comments/routes.ts commentInput | 04 Edit commentId, Edit replyId, Post owner cannot edit, tests/assignment2.test.ts | Passed |
| 4 | Author or post owner can delete a subtree, reject outsiders, retry interrupted removal | src/modules/comments/service.ts deleteComment and removeTree | 04 B removes tree, 05 Owner removes tree, checks nested CRUD including interrupted cleanup | Passed |
| 5 | Recipient indexes, default unread status and related resources | src/models/notification.ts Notification | tests/assignment3.test.ts and 05 A inbox | Passed |
| 5 | Automatic notifications for post and parent owners, skip self, no client creation field | src/modules/comments/service.ts createComment, src/graphql/schema.ts Mutation | 05 fresh tree, checks nested CRUD including self-comment and self-reply | Passed |
| 5 | Private newest-first inbox, sender and scoped count | src/modules/notifications/service.ts inbox and unseen | 05 A inbox, B inbox, None unseen, checks nested CRUD | Passed |
| 5 | Mark one repeatedly, mark all, manual deletion, deny outsiders | src/modules/notifications/service.ts markSeen, markAllSeen, remove | 05 C cannot mark/remove, Mark one, Mark all, Delete one | Passed |
| 5 | Remove alerts for descendants and posts | src/modules/comments/service.ts removeTree, src/modules/posts/service.ts deletePost | 05 Cleanup A/B, checks nested CRUD | Passed |
| 1–5 | Importable HTTP collection and empty secret values | postman/Local.postman_environment.json, postman/run-social.mjs run, tests/validate-artifacts.mjs | Newman 57 requests and 57 assertions, artifact validation | Passed |
| 3 | Manual Socket.IO workflow | postman/SOCKET_TESTING.md and postman/chat.html emit | Client download and script syntax checked, automated sockets exercised | Browser and Postman UI manual |
| 1–5 | Windows walkthrough and database inspection | ASSIGNMENT_TESTING_GUIDE.md steps 1–14 | Local MongoDB and Mailpit exercised | Compass UI and Atlas manual |

## Scope and decisions

- The supplied screenshots identify the session topics. No reactionsScript.txt or video files were found in the project. The code follows the existing TypeScript service structure. Authorization uses ownership and accepted follows. The existing app has no admin role or messaging block list.
- Reactions are embedded in posts. An explicit removal mutation keeps repeat votes idempotent. Only counts and the viewer's vote are returned.
- Comments use parent and post ObjectIds. The notification target is the new comment or reply. Existing is_read and notification_id fields are preserved. GraphQL uses MongoDB IDs.
- Presence is process-local. Only Socket.IO sends messages. GraphQL retrieves history. No Redis is required.
- Deletion works without replica-set transactions. Interrupted cleanup can require retrying the same deletion. The application does not run an automatic recovery worker.
- Automated tests exercise local MongoDB. Google OAuth and S3 with live external accounts were outside these five questions. Newman reports a Node fs.F_OK deprecation warning from its dependency chain.
