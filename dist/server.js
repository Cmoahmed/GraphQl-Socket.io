import mongoose from 'mongoose';
import { createServer } from 'node:http';
import { attachChat } from './modules/chat/socket.js';
import { Message } from './models/message.js';
import { config } from './config/index.js';
import { createApp } from './app.js';
import { User, Session, Credential, Follow } from './models/index.js';
import { Post } from './models/post.js';
import { Comment } from './models/comment.js';
import { Notification } from './models/notification.js';
// Question 25: Bootstrap
await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
await Promise.all([User.init(), Session.init(), Credential.init(), Follow.init(), Post.init(), Comment.init(), Notification.init()]);
// Question 1 - REST, GraphQL and Socket.IO share one server
await Message.init();
const server = createServer(createApp());
const io = attachChat(server);
// Question 1 - Keep the local server usable when another service owns port 3000
server.once('error', (error) => {
    if (error.code !== 'EADDRINUSE' || config.NODE_ENV !== 'development' || config.PORT !== 3000)
        throw error;
    console.warn('Port 3000 is busy. Trying development port 3001.');
    server.listen(3001);
});
server.once('listening', () => {
    const address = server.address();
    if (address && typeof address !== 'string')
        console.log(`Social App listening on http://localhost:${address.port}`);
});
server.listen(config.PORT);
for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => {
        void io.close().then(() => mongoose.disconnect());
    });
//# sourceMappingURL=server.js.map