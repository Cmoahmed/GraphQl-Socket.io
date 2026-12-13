import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { io, type Socket } from 'socket.io-client';
import { User } from '../src/models/index.js';
import { Message } from '../src/models/message.js';
import { Comment } from '../src/models/comment.js';
import { Notification } from '../src/models/notification.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.MONGODB_URI = 'mongodb://127.0.0.1/social_app_course_test';
const { createApp } = await import('../src/app.js');
const { attachChat } = await import('../src/modules/chat/socket.js');
const { AuthService } = await import('../src/modules/auth/service.js');
const server = createServer(createApp());
const chat = attachChat(server);
const api = request(server);
let mongo: MongoMemoryServer;
const clients: Socket[] = [];
const tokens: Record<string, string> = {};
const ids: Record<string, string> = {};
let url: string;
const missing = new mongoose.Types.ObjectId().toString();

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri('social_app_course_test'));
  const auth = new AuthService({ async sendCredential() { throw Error('Unexpected email'); } });
  for (const username of ['a','b','c']) {
    const user = await User.create({ username, email: username + '@example.test', verified: true });
    ids[username] = user.id;
    tokens[username] = (await auth.createSession(user.id)).accessToken;
  }
  tokens.expired = jwt.sign({ ...jwt.decode(tokens.a!) as object, exp: 1 }, process.env.JWT_SECRET!);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + (server.address() as { port: number }).port;
}, 180000);

afterAll(async () => {
  clients.forEach(c => c.disconnect());
  await chat.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

async function gql(user: string, query: string, code?: string) {
  const response = await api.post('/graphql').set('Authorization', 'Bearer ' + tokens[user]).send({ query });
  if (code) expect(response.body.errors?.[0].extensions.code).toBe(code);
  else {
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toBeTruthy();
  }
  return response.body.data;
}

// Questions 1 and 2 - Transport authentication, privacy, validation and atomic reactions
it('protects GraphQL, profiles, posts and reaction totals', async () => {
  await api.post('/graphql').send({ query: '{me{id}}' }).expect(401);
  for (const key of ['invalid','expired']) await gql(key, '{me{id}}', 'UNAUTHENTICATED');
  await gql('a', '{me{passwordHash}}', 'GRAPHQL_VALIDATION_FAILED');
  await gql('a', '{timeline(limit:51){id}}', 'BAD_USER_INPUT');
  await gql('a', '{post(postId:"bad"){id}}', 'BAD_USER_INPUT');
  await gql('a', 'mutation{deleteComment(commentId:"bad")}', 'BAD_USER_INPUT');
  await gql('a', `mutation{createComment(postId:"${missing}",content:"empty"){id}}`, 'NOT_FOUND');
  await gql('a', `mutation{updateComment(commentId:"${missing}",content:"edit"){id}}`, 'NOT_FOUND');
  expect((await gql('a','mutation{updateProfile(input:{bio:"Hi"}){bio}}')).updateProfile.bio).toBe('Hi');
  expect((await gql('b',`{profile(userId:"${ids.a}"){email}}`)).profile.email).toBeNull();
  const post = (await gql('a','mutation{createPost(content:"one"){id}}')).createPost.id;
  const p = `postId:"${post}"`;
  await User.updateOne({_id:ids.a}, {visibility:'PRIVATE'});
  await gql('c',`{post(${p}){id}}`,'FORBIDDEN');
  await gql('b',`{profile(userId:"${ids.a}"){bio}}`,'FORBIDDEN');
  expect((await gql('c','{timeline{id}}')).timeline).toEqual([]);
  await User.updateOne({_id:ids.a}, {visibility:'PUBLIC'});
  await gql('b',`mutation{updatePost(${p},content:"no"){id}}`,'FORBIDDEN');
  await gql('b',`mutation{deletePost(${p})}`,'FORBIDDEN');
  const vote = (user: string, type: string) => gql(user,`mutation{react(${p},type:${type}){type count mine}}`);
  await Promise.all([vote('a','LIKE'),vote('a','LIKE'),vote('b','LIKE')]);
  expect((await gql('b',`{post(${p}){reactions{count}}}`)).post.reactions).toEqual([{count:2}]);
  expect((await vote('a','LOVE')).react).toHaveLength(2);
  expect((await gql('a',`mutation{removeReaction(${p}){type count mine}}`)).removeReaction)
    .toEqual([{type:'LIKE',count:1,mine:false}]);
  await gql('a',`mutation{deletePost(${p})}`);
  await gql('a',`{post(${p}){id}}`,'NOT_FOUND');
});

// Questions 4 and 5 - Two owners and an unrelated viewer
it('checks nested CRUD, notification ownership, idempotency and cascade cleanup', async () => {
  const create = async () => (await gql('a','mutation{createPost(content:"topic"){id}}')).createPost.id;
  const post = await create();
  const p = `postId:"${post}"`;
  const root = async (who: string) => (await gql(who,`mutation{createComment(${p},content:"root"){id}}`)).createComment.id;
  const reply = async (who: string, parent: string) =>
    (await gql(who,`mutation{createReply(${p},parentId:"${parent}",content:"child"){id}}`)).createReply.id;
  const self = await root('a');
  await reply('a',self);
  expect(await Notification.countDocuments()).toBe(0);
  const main = await root('b');
  const child = await reply('a',main);
  const nested = await reply('b',child);
  await gql('b',`mutation{createReply(postId:"${await create()}",parentId:"${main}",content:"bad"){id}}`,'BAD_USER_INPUT');
  await gql('b',`mutation{createComment(${p},content:" "){id}}`,'BAD_USER_INPUT');
  await gql('b',`{replies(parentId:"${missing}"){id}}`,'NOT_FOUND');
  expect((await gql('a',`{comments(${p}){id replies{id}}}`)).comments).toEqual([
    {id:self,replies:[{id:expect.any(String)}]}, {id:main,replies:[{id:child}]}]);
  expect((await gql('a',`{replies(parentId:"${child}"){id parentId}}`)).replies).toEqual([{id:nested,parentId:child}]);
  const edit = (who: string, key: string, code?: string) =>
    gql(who,`mutation{updateComment(commentId:"${key}",content:"edited"){content}}`,code);
  await edit('a',main,'FORBIDDEN');
  await edit('c',child,'FORBIDDEN');
  await edit('b',main);
  await edit('a',child);
  const del = (who: string, key: string, code?: string) => gql(who,`mutation{deleteComment(commentId:"${key}")}`,code);
  await del('c',main,'FORBIDDEN');
  const inbox = (who: string) => gql(who,'{notifications{id sender{id} targetId type isSeen postId} unseenCount}');
  const a = await inbox('a');
  expect(a.unseenCount).toBe(2);
  expect(a.notifications[0]).toMatchObject({sender:{id:ids.b},type:'new_reply',targetId:nested,isSeen:false,postId:post});
  expect((await inbox('c')).notifications).toEqual([]);
  const nid = `notificationId:"${a.notifications[0].id}"`;
  await gql('c',`mutation{markSeen(${nid}){id}}`,'NOT_FOUND');
  await gql('c',`mutation{deleteNotification(${nid})}`,'NOT_FOUND');
  for (let i=0;i<2;i++) expect((await gql('a',`mutation{markSeen(${nid}){isSeen}}`)).markSeen.isSeen).toBe(true);
  expect((await gql('a','mutation{markAllSeen}')).markAllSeen).toBe(1);
  expect((await inbox('a')).unseenCount).toBe(0);
  expect((await inbox('b')).unseenCount).toBe(1);
  await gql('a',`mutation{deleteNotification(${nid})}`);
  await reply('b',child);
  const cleanup = vi.spyOn(Notification,'deleteMany').mockImplementationOnce(() => { throw Error('write failed'); });
  try { await del('a',main,'INTERNAL_SERVER_ERROR'); } finally { cleanup.mockRestore(); }
  await gql('b',`{replies(parentId:"${main}"){id}}`,'NOT_FOUND');
  await del('a',main);
  expect(await Comment.countDocuments({post})).toBe(2);
  expect(await Notification.countDocuments()).toBe(0);
  const extra = await reply('b',self);
  await reply('a',extra);
  await del('b',extra);
  expect(await Notification.countDocuments()).toBe(0);
  await root('b');
  await gql('a',`mutation{deletePost(${p})}`);
  expect(await Notification.countDocuments()).toBe(0);
  expect(await Comment.countDocuments()).toBe(0);
});

function connect(key: string) {
  const socket = io(url, { auth: { token: tokens[key] }, forceNew: true, reconnection: false });
  clients.push(socket);
  return socket;
}
const event = (s: Socket, name: string) => new Promise<any>(resolve => s.once(name, resolve));

// Question 3 - Real socket connections with multiple tabs and offline delivery
it('isolates chat, presence and typing and saves both directions', async () => {
  tokens.bad = 'invalid';
  for (const key of ['missing','bad','expired'])
    expect((await event(connect(key),'connect_error')).message).toBe('Authentication required');
  const c = connect('c');
  await event(c,'connect');
  const presence: string[] = [];
  c.on('user_online', x => presence.push('+' + x.userId));
  c.on('user_offline', x => presence.push('-' + x.userId));
  const leaked = vi.fn();
  c.on('new_message', leaked).on('user_typing', leaked);
  const a = connect('a');
  await event(a,'connect');
  const b = connect('b');
  await event(b,'connect');
  const tab = connect('b');
  await event(tab,'connect');
  const send = (receiverId: string, content: string) =>
    a.timeout(2000).emitWithAck('send_message',{receiverId,content,senderId:ids.c});
  const receiver = ids.b!;
  expect((await a.timeout(2000).emitWithAck('typing',{receiverId:'bad',isTyping:true})).success).toBe(false);
  for (const bad of [send('bad','x'), send(missing,'x'), send(receiver,' '), send(receiver,'x'.repeat(2001))])
    expect((await bad).success).toBe(false);
  const typing = event(b,'user_typing');
  await a.timeout(2000).emitWithAck('typing',{receiverId:receiver,isTyping:true});
  expect(await typing).toEqual({senderId:ids.a,isTyping:true});
  const delivered = vi.fn();
  b.on('new_message',delivered);
  const failed = vi.spyOn(Message.collection,'insertOne').mockRejectedValueOnce(Error('write failed'));
  try { expect((await send(receiver,'failed')).success).toBe(false); } finally { failed.mockRestore(); }
  const both = Promise.all([event(b,'new_message'),event(tab,'new_message')]);
  const ack = await send(receiver,'hello');
  expect(ack.message.senderId).toBe(ids.a);
  expect(await both).toEqual([ack.message,ack.message]);
  expect(delivered).toHaveBeenCalledTimes(1);
  expect(await Message.exists({_id:ack.message.id})).toBeTruthy();
  await b.timeout(2000).emitWithAck('send_message',{receiverId:ids.a,content:'answer'});
  b.disconnect();
  await pause(80);
  expect(presence).toEqual(['+'+ids.a,'+'+ids.b]);
  const offline = event(c,'user_offline');
  tab.disconnect();
  expect((await offline).userId).toBe(receiver);
  expect((await send(receiver,'offline')).success).toBe(true);
  const query = `{messages(userId:"${ids.a}"){content sender{id} receiver{id}}}`;
  expect((await gql('b',query)).messages.map((m: {content:string}) => m.content)).toEqual(['offline','answer','hello']);
  expect((await gql('c',query)).messages).toEqual([]);
  expect(await Message.countDocuments()).toBe(3);
  const reconnected = connect('b');
  await event(reconnected,'connect');
  await api.post('/api/auth/logout').set('Authorization','Bearer '+tokens.b).expect(204);
  const disconnected = event(reconnected,'disconnect');
  reconnected.on('new_message',leaked);
  expect((await send(receiver,'after logout')).success).toBe(true);
  await disconnected;
  await gql('b',query,'UNAUTHENTICATED');
  expect(leaked).not.toHaveBeenCalled();
},15000);
