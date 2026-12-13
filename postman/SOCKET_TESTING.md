# Question 3 | Private chat lab

Start the backend and complete folder 00 first. The HTTP collection covers history only. A Socket.IO connection stays open so the server can push events. A room groups all open connections for one authenticated user.

1. In Postman choose New → Socket.IO if available. Use ws://localhost:3001, path /socket.io and default namespace /. Use the Socket.IO 4 client protocol. A plain WebSocket request cannot send Socket.IO events directly.
2. If your client offers a handshake **auth object**, set it to `{"token":"{{tokenC}}"}`. Use the actual raw token locally if substitution is unavailable. The socket reads auth.token. An HTTP Authorization header or URL parameter alone will fail. Do not put tokens in URLs.
3. If you cannot set handshake auth, open **postman/chat.html** from disk in three tabs after starting your own local server. It loads the client from that server. Paste each raw access token into its tab and click Connect. The log subscribes to all four events and shows acknowledgements. For a different port change both localhost URLs in the file.
4. Connect C first. In Postman enable listeners for user_online, user_offline, new_message and user_typing before connecting A and B. Connect A and B with tokenA and tokenB. C sees each user ID online once. Connect a second B tab. C should see no duplicate.
5. From A emit **send_message** with one JSON object `{"receiverId":"{{userBId}}","content":"Hello from A"}`. Substitute B's actual ID. Enable the acknowledgement option if available. In the HTML tab enter B's ID, enter the message and click Send. A gets success true and message.id. Both B tabs receive new_message with the same ID. C gets nothing. B can reply using A's ID. Empty content should give success false.
6. From A emit **typing** with `{"receiverId":"{{userBId}}","isTyping":true}` then false, or use Typing and Stop typing. Only B receives user_typing with A's senderId. Nothing is saved for typing.
7. Disconnect one B tab, then the other. Only the second disconnect emits user_offline. Send while B is offline. Reconnect B with a fresh token if needed. Run folder 03 as A, or select B's token and query messages with userAId. History is newest first. Offline messages are retrieved through history. C's conversation with A stays empty.
8. Try a missing or expired token and expect connect_error. Access tokens expire after 15 minutes. Log in again and reconnect. Presence uses one server's memory and resets on restart.

For a repeatable check run `npm.cmd test -- tests/social.test.ts`. It uses socket.io-client, ephemeral ports and isolated MongoDB. Close the manual tabs when done.
