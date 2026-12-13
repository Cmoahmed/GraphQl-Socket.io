import '../tests/local-mongo.mjs';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import newman from 'newman';

// Question 1 - Newman with disposable MongoDB and an in-process verification inbox
const collection = JSON.parse(readFileSync('postman/Social-App.postman_collection.json','utf8'));
const env = JSON.parse(readFileSync('postman/Local.postman_environment.json','utf8'));
const mongo = await MongoMemoryServer.create();
let server;
let requests = 0, checks = 0;
try {
  Object.assign(process.env, { NODE_ENV:'test', MONGODB_URI:mongo.getUri('social_app_course_test'),
    JWT_SECRET:randomBytes(48).toString('hex'), S3_UPLOADS_ENABLED:'false' });
  const { createApp } = await import('../dist/app.js');
  await mongoose.connect(process.env.MONGODB_URI);
  const mail = new Map();
  server = createApp({ async sendCredential(email, purpose, token) { mail.set(email, token); } }).listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const entry of env.values) {
    if (entry.key === 'baseUrl') entry.value = base;
    if (entry.key === 'graphqlUrl') entry.value = base + '/graphql';
  }
  async function run(item, environment) {
    const result = await new Promise((resolve,reject) => {
      newman.run({ collection:{...collection,item}, environment, reporters:[], bail:true },
        (error,summary) => error ? reject(error) : resolve(summary));
    });
    const failure = result.run.failures[0];
    if (failure) throw Error(failure.source.name + ' - ' + failure.error.name + ' ' + failure.error.test);
    requests += result.run.stats.requests.total;
    checks += result.run.stats.assertions.total;
    return result.environment;
  }
  const setup = collection.item[0].item;
  const state = await run(setup.slice(0,3),env);
  for (const key of 'ABC') {
    const credential = mail.get('social' + key.toLowerCase() + state.get('runId') + '@example.test');
    if (!credential) throw Error('Missing verification mail');
    state.set('credential'+key,credential);
  }
  await run([...setup.slice(3), ...collection.item.slice(1)], state.toJSON());
  console.log('Newman passed', requests, 'requests and', checks, 'assertions');
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await mongo.stop();
}
