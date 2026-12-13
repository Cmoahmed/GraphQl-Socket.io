# Social App | Windows testing guide

## 1. Prerequisites

Open this repository folder in VS Code and use Terminal → New Terminal (PowerShell). Install Node.js 24 with npm. Run `node -v` and `npm.cmd -v`. Use `npm.cmd ci` on a fresh checkout. Dependencies are already installed on this machine.

The server needs MongoDB. Manual registration and password recovery also need SMTP. The steps below use Mailpit. Postman and Compass are optional inspection tools. Docker, Redis, S3 and Google sign-in are unnecessary for these exercises.

## 2. Environment

Keep an existing .env. For a new checkout run these commands from the repository root.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Paste the generated value into JWT_SECRET in .env, replacing the placeholder only on a new setup. Never share .env or a populated Postman environment. Changing the secret invalidates access tokens. Restart after edits.

| Variable | Local value and meaning |
|---|---|
| NODE_ENV | development for normal use. Tests set test themselves |
| PORT | 3000 by default. Development tries 3001 if 3000 is busy. Use 3001 explicitly for a fixed local port |
| MONGODB_URI | mongodb://127.0.0.1:27017/social_app_course selects the application database |
| JWT_SECRET | Private signing value, at least 32 characters |
| SMTP_HOST / SMTP_PORT | 127.0.0.1 and 1025 for Mailpit on the same machine |
| SMTP_SECURE / MAIL_FROM | false and noreply@socialapp.test for the local sender |
| GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI | Optional OAuth settings. Leave the example defaults for password login |
| S3_UPLOADS_ENABLED / AWS_REGION / AWS_S3_BUCKET | Keep false and both AWS fields blank unless using existing private uploads |

## 3. MongoDB

The Windows MongoDB service was running here. On another machine install MongoDB Community Server with the Windows MSI, choose Complete and install as a service. Select Compass during installation or install the standalone Windows Compass application. Check `Get-Service MongoDB`. If stopped run `Start-Service MongoDB` in Administrator PowerShell. For an existing Atlas deployment use its connection string with /social_app_course before any query string, appropriate network access and a database user. Keep credentials private.

In Compass choose New connection, paste the same URI, Connect and expand **social_app_course**. Refresh after writing data. MongoDB creates collections on first write or model initialization. No manual collection setup is needed. The separate automated database social_app_course_test disappears after the disposable server stops.

## 4. Email verification

In a separate PowerShell terminal run the installed executable and leave it open.

```powershell
& "$HOME\Downloads\mailpit.exe" --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025
```

If missing, extract the Windows Mailpit executable into Downloads. Alternatively use `docker run --rm -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit`. With both services inside a Docker network set SMTP_HOST to the Mailpit service name. Open http://localhost:8025. This local inbox captures verification and reset mail without delivering to external addresses.

## 5. Start the backend

```powershell
npm.cmd run build
npm.cmd start
```

On this PC MySQL occupies port 3000. Expect a busy-port warning followed by `Social App listening on http://localhost:3001`. Open http://localhost:3001/api/health and look for status ok. Use POST http://localhost:3001/graphql for GraphQL. There is no browser playground. For live reload use `npm.cmd run dev` alone. Stop a server with Ctrl+C.

Always follow the printed port. If 3000 is free and you want the same 3001 URLs, run `$env:PORT='3001'` in PowerShell before starting the server. When using Google OAuth separately, match the callback port in both the provider configuration and GOOGLE_REDIRECT_URI.

## 6. Import Postman files

Use Import → Files, select both files below and click Import. Choose **Local Social GraphQL** in the environment selector. Open **Social App - GraphQL and Chat**. Use local variable values and keep them private.

- [Collection](postman/Social-App.postman_collection.json)
- [Environment](postman/Local.postman_environment.json)

The URLs are prefilled. If using a different port change both baseUrl and graphqlUrl. Only credentialA, credentialB and credentialC need manual entry at the default URLs. Run requests individually in order for the first pass. Do not run past registration until all three credentials are available.

## 7. Create A, B and C

Send Register A first. Its pre-request script generates runId and a disposable password shared by this test trio. Register B then C. Expect 201 each. The emails start with sociala, socialb and socialc followed by that runId at example.test. Open the matching messages in Mailpit. Copy only the text after **Your verify credential** on the first line to the corresponding credential variable. Save. Run Verify A → Login A → Verify B → Login B → Verify C → Login C. Each returns 200. Verification consumes the credential. Login saves tokenA/B/C and userAId, userBId, userCId from data.accessToken and data.userId. A owns the post, B comments and C tests privacy. Repeat from Register A for fresh accounts. This creates disposable accounts in the selected development database.

## 8. Question 1

Run folder 01. REST health returns ok. My profile returns the logged-in A ID. The same HTTP server also accepts Socket.IO connections. Registration and login stay public REST operations.

## 9. Question 2

A query reads data. A mutation changes it. The server builds context from the signed JWT and active session. Authentication identifies the user. Authorization checks the requested action, including private profile visibility and ownership.

Run folder 02 in order. B sees A's public fields and a null email. A updates the bio, creates two posts and edits the first. The requests save postId and otherId. B can read the updated post. Keep these IDs for subsequent folders. Run folder 06 after 05 for LIKE → LOVE → timeline → removal. The count stays one on replacement and removal returns an empty list. Folder 07 checks missing credentials, invalid credentials and C's forbidden post deletion. Folder 08 checks invalid input and missing documents before deleting A's two test posts. Run 08 last.

For a manual example POST to {{graphqlUrl}} with Content-Type application/json and Authorization Bearer {{tokenB}}. Use Body → raw → JSON.

```json
{"query":"query Read($id:ID!){post(postId:$id){id content author{username}}}","variables":{"id":"{{postId}}"}}
```

Expect data.post.id to match postId, content "Cairo at sunset" and A's username. Remove Authorization and expect HTTP 401 with UNAUTHENTICATED. With a valid login, errors can arrive under errors even on HTTP 200. The appendix gives every collection operation and expected field or error. Lists default to page 1 and limit 20. Use pages 1–1000 and limits 1–50.

## 10. Question 3

Follow [the Socket.IO lab](postman/SOCKET_TESTING.md) with A, B and C. Send in both directions before running folder 03. Confirm A sees the conversation and C's history with A is empty. messageId is saved when history contains messages. In Compass open messages. Check sender, receiver, content and createdAt. Match _id with the acknowledgement. A typing event creates no row.

## 11. Question 4

Run folder 04 using the post from 02. B comments → A replies → B replies again. Check commentId, replyId and nestedReplyId. Main comments returns roots only. Direct replies returns A's reply. Edit commentId as B and replyId as A. Both contents become Edited. A cannot edit B's text and C cannot delete it. Both return FORBIDDEN. B removes the tree. Empty roots should return an empty list. In Compass check comments before and after removal. A root has parent null. Each reply points to its immediate parent and all three share post.

## 12. Question 5

Folder 05 creates a fresh tree first. A receives two notifications, B receives one. A inbox saves notificationId from the newest record. C's mark and delete return NOT_FOUND to keep other inboxes private. Mark one → Mark all changes the remaining one → None unseen returns zero → Delete one. The post owner removes the root. Cleanup A and Cleanup B should both return empty lists. In Compass check notifications.target_id against the comment or reply, recipient_id against the owner, and sender_id against the author. is_read changes to true. GraphQL exposes this as isSeen and uses MongoDB _id for notificationId. The older notification_id UUID remains stored.

### Compass and mongosh

In Compass paste the filter object inside find(...) after replacing each placeholder with its 24-character ID. For mongosh connect to the same server and run the following while the matching records exist. Use folder 06 before removal to see embedded reactions in posts.

```javascript
use social_app_course
db.users.find({_id:ObjectId("USER_A_ID")},{username:1,verified:1})
db.posts.find({_id:ObjectId("POST_ID")},{content:1,reactions:1})
db.comments.find({post:ObjectId("POST_ID"),parent:null})
db.comments.find({parent:ObjectId("COMMENT_ID")})
db.messages.find({sender:ObjectId("USER_A_ID"),receiver:ObjectId("USER_B_ID")})
db.notifications.find({recipient_id:ObjectId("USER_A_ID"),is_read:false})
db.notifications.find({target_id:ObjectId("REPLY_ID")})
db.comments.countDocuments({post:ObjectId("POST_ID")})
db.notifications.countDocuments({post:ObjectId("POST_ID")})
```

Both final counts should be zero after the tree is gone. The deletion service marks each level, then removes children before parents. A standalone MongoDB server supports this. Multiple writes are not atomic. After an interruption retry deletion with the original ID.

## 13. Automated checks

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run validate:artifacts
npm.cmd run postman:social
npm.cmd run smoke
```

Expect zero TypeScript errors, 39 passing tests in five files and 57 successful Newman requests with 57 assertions. The Newman runner builds the server, uses a disposable inbox and checks the exported requests. The chat test uses live sockets. Automated data tests use temporary MongoDB instances. Leave TEST_MONGODB_URI unset. The Windows helper tries installed MongoDB executables before a download. To select another binary set $env:MONGOMS_SYSTEM_BINARY to its full mongod.exe path. The existing smoke command needs local MongoDB on 27017 and port 3031 free. It initializes application indexes and checks health, 404 and authentication without creating test users.

## 14. Troubleshooting

| Symptom | Check |
|---|---|
| Connection refused | Check the MongoDB service and URI. For Atlas verify network access |
| Port already in use | Stop the previous backend with Ctrl+C or update PORT and client URLs |
| Configuration error | Check .env location, JWT_SECRET length and exact database name |
| Invalid or expired JWT | Login again after 15 minutes. Use one Bearer prefix for HTTP and a raw token for sockets |
| FORBIDDEN | Check the active account, post ownership and profile visibility |
| Schema error or HTTP 200 with errors | Read errors[0].message and extensions.code. Check field spelling, argument types and non-null fields |
| Socket connection fails | Check auth.token, path /socket.io, namespace / and Socket.IO client mode. Reload the HTML after starting the server |
| No email | Start Mailpit before registering. Check SMTP_HOST, port 1025 and inbox 8025. POST /api/auth/resend-verification with the original email if needed |
| Undefined Postman variables | Select Local Social GraphQL and complete earlier requests including Login. Check the Tests results before continuing |
| Missing Compass data | Refresh social_app_course on the same URI. Check before deletion. Automated test data is temporary |

## Exact GraphQL request appendix

All operations below use POST {{graphqlUrl}}, Content-Type application/json and the listed Authorization value. In Postman choose Body → GraphQL, paste the operation in Query and use `{}` in Variables. The exported collection wraps each operation as JSON with query and variables. Double braces are Postman substitutions. Successful responses contain the indicated field and no errors. Negative requests check errors[0].extensions.code.

### 01 - GraphQL And Application Integration

- **My profile** with `Bearer {{tokenA}}` expects `data.me`
  `{me{id username email}}`

### 02 - GraphQL Queries And Mutations

- **Public profile** with `Bearer {{tokenB}}` expects `data.profile`
  `{profile(userId:"{{userAId}}"){username email}}`
- **Update profile** with `Bearer {{tokenA}}` expects `data.updateProfile`
  `mutation{updateProfile(input:{bio:"Photography student"}){bio}}`
- **Create postId** with `Bearer {{tokenA}}` expects `data.createPost`
  `mutation{createPost(content:"Cairo at sunset - postId"){id author{id}}}`
- **Create otherId** with `Bearer {{tokenA}}` expects `data.createPost`
  `mutation{createPost(content:"Cairo at sunset - otherId"){id author{id}}}`
- **Update post** with `Bearer {{tokenA}}` expects `data.updatePost`
  `mutation{updatePost(postId:"{{postId}}",content:"Cairo at sunset"){id content}}`
- **Read post** with `Bearer {{tokenB}}` expects `data.post`
  `{post(postId:"{{postId}}"){id content author{username} reactions{type count}}}`

### 03 - Chat History

- **Chat A with B** with `Bearer {{tokenA}}` expects `data.messages`
  `{messages(userId:"{{userBId}}",page:1,limit:20){id content sender{id} receiver{id} createdAt}}`
- **C cannot read A-B** with `Bearer {{tokenC}}` expects `data.messages`
  `{messages(userId:"{{userAId}}"){id}}`

### 04 - Comments And Replies

- **B comments** with `Bearer {{tokenB}}` expects `data.createComment`
  `mutation{createComment(postId:"{{postId}}",content:"Where was this?"){id parentId}}`
- **A replies** with `Bearer {{tokenA}}` expects `data.createReply`
  `mutation{createReply(postId:"{{postId}}",parentId:"{{commentId}}",content:"Zamalek"){id parentId}}`
- **B replies again** with `Bearer {{tokenB}}` expects `data.createReply`
  `mutation{createReply(postId:"{{postId}}",parentId:"{{replyId}}",content:"Thanks!"){id}}`
- **Main comments** with `Bearer {{tokenA}}` expects `data.comments`
  `{comments(postId:"{{postId}}"){id parentId author{username} replies{id}}}`
- **Direct replies** with `Bearer {{tokenB}}` expects `data.replies`
  `{replies(parentId:"{{commentId}}"){id content}}`
- **Edit commentId** with `Bearer {{tokenB}}` expects `data.updateComment`
  `mutation{updateComment(commentId:"{{commentId}}",content:"Edited"){content}}`
- **Edit replyId** with `Bearer {{tokenA}}` expects `data.updateComment`
  `mutation{updateComment(commentId:"{{replyId}}",content:"Edited"){content}}`
- **Post owner cannot edit** with `Bearer {{tokenA}}` expects `FORBIDDEN`
  `mutation{updateComment(commentId:"{{commentId}}",content:"No"){id}}`
- **C cannot delete** with `Bearer {{tokenC}}` expects `FORBIDDEN`
  `mutation{deleteComment(commentId:"{{commentId}}")}`
- **B removes tree** with `Bearer {{tokenB}}` expects `data.deleteComment`
  `mutation{deleteComment(commentId:"{{commentId}}")}`
- **Empty roots** with `Bearer {{tokenA}}` expects `data.comments`
  `{comments(postId:"{{postId}}"){id}}`

### 05 - Notifications

- **B comments** with `Bearer {{tokenB}}` expects `data.createComment`
  `mutation{createComment(postId:"{{postId}}",content:"Where was this?"){id parentId}}`
- **A replies** with `Bearer {{tokenA}}` expects `data.createReply`
  `mutation{createReply(postId:"{{postId}}",parentId:"{{commentId}}",content:"Zamalek"){id parentId}}`
- **B replies again** with `Bearer {{tokenB}}` expects `data.createReply`
  `mutation{createReply(postId:"{{postId}}",parentId:"{{replyId}}",content:"Thanks!"){id}}`
- **A inbox** with `Bearer {{tokenA}}` expects `data.notifications`
  `{notifications{id targetId type isSeen sender{username} postId} unseenCount}`
- **B inbox** with `Bearer {{tokenB}}` expects `data.notifications`
  `{notifications{id type} unseenCount}`
- **C cannot mark** with `Bearer {{tokenC}}` expects `NOT_FOUND`
  `mutation{markSeen(notificationId:"{{notificationId}}"){id}}`
- **C cannot remove** with `Bearer {{tokenC}}` expects `NOT_FOUND`
  `mutation{deleteNotification(notificationId:"{{notificationId}}")}`
- **Mark one** with `Bearer {{tokenA}}` expects `data.markSeen`
  `mutation{markSeen(notificationId:"{{notificationId}}"){isSeen}}`
- **Mark all** with `Bearer {{tokenA}}` expects `data.markAllSeen`
  `mutation{markAllSeen}`
- **None unseen** with `Bearer {{tokenA}}` expects `data.unseenCount`
  `{unseenCount}`
- **Delete one** with `Bearer {{tokenA}}` expects `data.deleteNotification`
  `mutation{deleteNotification(notificationId:"{{notificationId}}")}`
- **Owner removes tree** with `Bearer {{tokenA}}` expects `data.deleteComment`
  `mutation{deleteComment(commentId:"{{commentId}}")}`
- **Cleanup A** with `Bearer {{tokenA}}` expects `data.notifications`
  `{notifications{id}}`
- **Cleanup B** with `Bearer {{tokenB}}` expects `data.notifications`
  `{notifications{id}}`

### 06 - Reactions And Timeline

- **React LIKE** with `Bearer {{tokenB}}` expects `data.react`
  `mutation{react(postId:"{{postId}}",type:LIKE){type count mine}}`
- **React LOVE** with `Bearer {{tokenB}}` expects `data.react`
  `mutation{react(postId:"{{postId}}",type:LOVE){type count mine}}`
- **Timeline** with `Bearer {{tokenA}}` expects `data.timeline`
  `{timeline(page:1,limit:20){id author{id} reactions{type count}}}`
- **Remove reaction** with `Bearer {{tokenB}}` expects `data.removeReaction`
  `mutation{removeReaction(postId:"{{postId}}"){count}}`

### 07 - Authentication And Authorization Tests

- **No token** with no header expects `UNAUTHENTICATED`
  `{me{id}}`
- **Invalid token** with `Bearer invalid` expects `UNAUTHENTICATED`
  `{me{id}}`
- **C cannot delete post** with `Bearer {{tokenC}}` expects `FORBIDDEN`
  `mutation{deletePost(postId:"{{postId}}")}`

### 08 - Validation And Error Tests

- **Invalid ID** with `Bearer {{tokenA}}` expects `BAD_USER_INPUT`
  `{post(postId:"no"){id}}`
- **Missing post** with `Bearer {{tokenA}}` expects `NOT_FOUND`
  `{post(postId:"000000000000000000000000"){id}}`
- **Empty comment** with `Bearer {{tokenA}}` expects `BAD_USER_INPUT`
  `mutation{createComment(postId:"{{postId}}",content:" "){id}}`
- **Limit** with `Bearer {{tokenA}}` expects `BAD_USER_INPUT`
  `{timeline(limit:51){id}}`
- **Delete otherId** with `Bearer {{tokenA}}` expects `data.deletePost`
  `mutation{deletePost(postId:"{{otherId}}")}`
- **Delete postId** with `Bearer {{tokenA}}` expects `data.deletePost`
  `mutation{deletePost(postId:"{{postId}}")}`
