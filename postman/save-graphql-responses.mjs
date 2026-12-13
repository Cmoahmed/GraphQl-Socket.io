// Execute only this assignment against the running local app and save one Postman example per request.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { STATUS_CODES } from 'node:http';
import { parse, print } from 'graphql';
import newman from 'newman';
import { io } from 'socket.io-client';

const readJson = async file => JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
const collection = await readJson('Social-App.postman_collection.json');
const environment = await readJson('Local.postman_environment.json');
const base = 'http://localhost:3001';
assert.equal(environment.values.find(e => e.key === 'baseUrl').value, base);
assert.equal(environment.values.find(e => e.key === 'graphqlUrl').value, base + '/graphql');
assert.ok(environment.values.every(e => ['baseUrl','graphqlUrl'].includes(e.key) || !e.value));

collection.info.name = 'Social App - GraphQL Assignment';
collection.info.description = [
  'Run folders 00–08 in order with the Local Social GraphQL environment. Each saved example sits under its request. Login tokens have been removed.',
  'Use the local API on port 3001 and Mailpit on ports 1025 and 8025. Register A starts a new test run. A owns the posts, B comments, and C checks permissions.',
  'Verification uses only the new test addresses in local Mailpit. To verify manually, enter credentialA, credentialB and credentialC after registration.',
  'The saved chat history includes messages sent through Socket.IO between A and B. On a fresh run, send messages before folder 03 to populate history.',
  'Expected failures have a named GraphQL error code. A successful negative test means the server rejected the operation. The last two requests delete the two posts created in folder 02.',
].join('\n\n');

const [setup, app, posts, chat, discussion, notices, votes, access, errors] = collection.item;
setup.name = '00 - Register, verify and log in';
app.name = '01 - REST and GraphQL integration';
posts.name = '02 - Profiles and posts';
chat.name = '03 - Private chat history';
discussion.name = '04 - Comments and nested replies';
notices.name = '05 - Notifications and seen status';
votes.name = '06 - Reactions and timeline';
access.name = '07 - Authentication and authorization';
errors.name = '08 - Validation and cleanup';

function request(folder, name) {
  const found = folder.item.find(item => item.name === name);
  assert.ok(found, 'Unknown request ' + name);
  return found;
}
function setOperation(item, query, variables = {}) {
  item.request.body.raw = JSON.stringify({query, variables});
}
function extra(name, query, user, check) {
  return {
    name,
    request: { ...structuredClone(request(app,'My profile').request),
      header: [{ key: 'Content-Type', value: 'application/json' }, { key:'Authorization', value:'Bearer {{token'+user+'}}' }],
      body: { mode:'raw', raw:JSON.stringify({query, variables:{}}) } },
    event: [{ listen:'test', script:{ type:'text/javascript', exec:[
      'pm.test(' + JSON.stringify(name) + ', function () {',
      '  pm.response.to.have.status(200);',
      '  const result = pm.response.json(), d = result.data;',
      ...(check.startsWith('pm.expect(result.errors[') ? [] : ['  pm.expect(result.errors).to.be.undefined;']),
      '  ' + check,
      '});'
    ] } }]
  };
}
const reject = code => 'pm.expect(result.errors[0].extensions.code).to.eql("' + code + '");';

// Question 1 - Use the same registration and login routes as the REST app.
for (const who of 'ABC') {
  const verify = request(setup,'Verify ' + who);
  verify.event.unshift({ listen:'prerequest', script:{ type:'text/javascript', exec:[
    'const key = "credential' + who + '";',
    'const run = pm.environment.get("runId");',
    'if (!pm.environment.get(key) && /^\\d{13}$/.test(run) && pm.variables.replaceIn("{{baseUrl}}") === "http://localhost:3001") {',
    '  const recipient = "social' + who.toLowerCase() + '" + run + "@example.test";',
    '  const inbox = "http://127.0.0.1:8025/api/v1/";',
    '  pm.sendRequest(inbox + "search?query=" + encodeURIComponent("to:" + recipient), function (err, res) {',
    '    if (err || res.code !== 200) throw Error("Start local Mailpit or enter the verification credential manually.");',
    '    const msg = res.json().messages.find(m => m.To.some(t => t.Address === recipient) && m.Subject === "Verify your Social App account");',
    '    if (!msg) throw Error("Missing this test account’s verification email");',
    '    pm.sendRequest(inbox + "message/" + msg.ID, function (error, response) {',
    '      if (error) throw Error("Cannot read test email");',
    '      const match = response.json().Text.match(/Your verify credential: (\\S+)/);',
    '      if (!match) throw Error("Missing verification code");',
    '      pm.variables.set(key, match[1]);',
    '    });',
    '  });',
    '}'
  ] } });
}

// Question 2 - GraphQL inputs, ownership, reaction aggregation and enum validation.
setOperation(request(posts, 'Update profile'),
  'mutation UpdateProfile($input:ProfileInput!){updateProfile(input:$input){id username bio}}',
  {input:{bio:'Photography student'}});
setOperation(request(posts, 'Create postId'), 'mutation{createPost(content:"An evening on the Nile"){id content author{id username}}}');
setOperation(request(posts, 'Create otherId'), 'mutation{createPost(content:"A walk through Zamalek"){id content author{id username}}}');
setOperation(request(posts, 'Update post'), 'mutation{updatePost(postId:"{{postId}}",content:"Cairo at sunset"){id content updatedAt}}');
setOperation(request(posts, 'Read post'), '{post(postId:"{{postId}}"){id content author{id username} createdAt reactions{type count mine}}}');
access.item.push(extra('B cannot edit the post','mutation{updatePost(postId:"{{postId}}",content:"Denied"){id}}','B',reject('FORBIDDEN')));
errors.item.splice(-2,0,
  extra('Required content is missing','mutation{createPost{id}}','A',reject('GRAPHQL_VALIDATION_FAILED')),
  extra('Unknown reaction enum','mutation{react(postId:"{{postId}}",type:UNKNOWN){count}}','B',reject('GRAPHQL_VALIDATION_FAILED'))
);
const repeat = structuredClone(request(votes,'React LIKE'));
repeat.name = 'Repeat LIKE without duplicating it';
repeat.event[0].script.exec[0] = 'pm.test("Repeated LIKE stays at one", function () {';
votes.item.splice(1,0,repeat);
votes.item.splice(3,0,extra('A also reacts with LOVE','mutation{react(postId:"{{postId}}",type:LOVE){type count mine}}','A',
  'pm.expect(d.react).to.eql([{type:"LOVE",count:2,mine:true}]);'));
setOperation(request(votes,'Timeline'), 'query Timeline($page:Int!, $limit:Int!){timeline(page:$page,limit:$limit){id content author{id username} reactions{type count mine}}}', {page:1,limit:2});
const removal = request(votes,'Remove reaction');
votes.item.splice(-1,0,extra('A removes one of two reactions','mutation{removeReaction(postId:"{{postId}}"){type count mine}}','A',
  'pm.expect(d.removeReaction).to.eql([{type:"LOVE",count:1,mine:false}]);'));
removal.name = 'B removes the last reaction';

// Question 4 - Cross-post rejection and deletion of a reply subtree.
setOperation(request(discussion,'Main comments'),
  '{comments(postId:"{{postId}}"){id postId parentId content author{username} replies{id content parentId author{username} replies{id content parentId}}}}');
discussion.item.splice(-2,0,
  extra('Reject a parent from another post','mutation{createReply(postId:"{{otherId}}",parentId:"{{commentId}}",content:"Wrong thread"){id}}','B',reject('BAD_USER_INPUT')),
  extra('A deletes the reply and its descendants','mutation{deleteComment(commentId:"{{replyId}}")}','A','pm.expect(d.deleteComment).to.be.true;'),
  extra('No replies remain under the root','{replies(parentId:"{{commentId}}"){id}}','B','pm.expect(d.replies).to.be.empty;')
);

// Question 5 - Verify recipient ownership and the unseen count after marking one.
notices.item.splice(notices.item.indexOf(request(notices,'Mark all')),0,
  extra('A has one unseen notification','{unseenCount}','A','pm.expect(d.unseenCount).to.eql(1);'));
setOperation(request(notices,'B inbox'),'{notifications{id postId targetId type isSeen sender{username} createdAt} unseenCount}');

const names = {
  'Create postId':'Create the main post', 'Create otherId':'Create a second post', 'Delete otherId':'Delete the second post',
  'Delete postId':'Delete the main post', 'Edit commentId':'B edits the main comment', 'Edit replyId':'A edits the reply',
  'Limit':'Page size exceeds the maximum', 'Invalid ID':'Invalid post ID', 'C cannot read A-B':'C cannot read the A and B conversation',
  'B replies again':'B creates a nested reply', 'A inbox':'A reads post and reply notifications', 'B inbox':'B reads reply notifications',
  'C cannot mark':'C cannot mark A’s notification as seen', 'C cannot remove':'C cannot delete A’s notification',
  'Owner removes tree':'A removes the comment tree as post owner', 'Cleanup A':'Verify cleanup for A', 'Cleanup B':'Verify cleanup for B',
  'Mark one':'A marks one notification as seen','Mark all':'A marks all remaining notifications as seen','None unseen':'Verify zero unseen notifications',
  'Delete one':'A deletes one notification','Empty roots':'Check that no main comments remain','B removes tree':'B deletes the main comment'
};

// Native Postman GraphQL bodies keep the query and its variables in separate editors.
for (const folder of collection.item) {
  for (const [i,item] of folder.item.entries()) {
    item.name = String(i+1).padStart(2,'0') + ' - ' + (names[item.name] ?? item.name);
    if (item.request.url !== '{{graphqlUrl}}') continue;
    const {query,variables} = JSON.parse(item.request.body.raw);
    let operation = query;
    const parameters = [];
    operation = operation.replace(/"\{\{(\w+)\}\}"/g, (_,key) => {
      if (!variables[key]) parameters.push('$' + key + ': ID!');
      variables[key] = '{{' + key + '}}';
      return '$' + key;
    });
    if (/^(mutation)?\{/.test(operation)) {
      const name = operation.match(/\{(\w+)/)[1];
      const kind = operation.startsWith('mutation') ? 'mutation' : 'query';
      const signature = parameters.length ? '(' + parameters.join(', ') + ')' : '';
      operation = kind + ' ' + name[0].toUpperCase() + name.slice(1) + signature + operation.slice(operation.indexOf('{'));
    }
    item.request.body = { mode:'graphql', graphql:{ query:print(parse(operation)),variables:JSON.stringify(variables,null,2) } };
  }
}

// Question 3 - Persist both directions through the authenticated Socket.IO transport.
async function exchange(state) {
  const sockets = [];
  try {
    for (const who of 'AB') {
      const s = io(base, {auth:{token:state.get('token'+who)},reconnection:false,timeout:4000});
      sockets.push(s);
      await new Promise((resolve,reject) => s.once('connect',resolve).once('connect_error',reject));
    }
    for (const [sender, receiver, content] of [[0,'B','Did you see the sunset in Cairo?'],[1,'A','Yes, the view from Zamalek was beautiful!']]) {
      const result = await sockets[sender].timeout(4000).emitWithAck('send_message',{receiverId:state.get('user'+receiver+'Id'), content});
      assert.equal(result.success,true);
    }
  } finally { sockets.forEach(s => s.disconnect()); }
}

const counts = {requests:0, checks:0, expectedErrors:0};
const sensitive = /^(accessToken|refreshToken|password|passwordHash|credential|tokenHash|otp|jwt)$/i;
function saveExample(item, response) {
  const body = response.json();
  const status = STATUS_CODES[response.code];
  const code = body.errors?.[0]?.extensions?.code;
  if (code) counts.expectedErrors++;
  const label = code ? 'Expected ' + code : body.data?.accessToken ? 'Login (tokens redacted)' : 'Success';
  item.response = [{
    name: response.code + ' ' + status + ' - ' + label,
    originalRequest: structuredClone(item.request), status, code:response.code,
    _postman_previewlanguage:'json',
    header: response.headers.toJSON().filter(h => /^(content-type|date|cache-control)$/i.test(h.key)),
    cookie:[], body:JSON.stringify(body,(key,value) => sensitive.test(key) ? '<redacted>' : value,2)
  }];
}

async function run(folders, env) {
  const items = folders.flatMap(f => f.item);
  const result = await new Promise((resolve,reject) => {
    newman.run({collection:{info:collection.info,item:structuredClone(folders)}, environment:env,
      reporters:[], bail:true, timeoutRequest:10000, timeoutScript:10000,ignoreRedirects:true
    }, (err,summary) => err ? reject(err) : resolve(summary));
  });
  const failure = result.run.failures[0];
  if (failure) {
    const last = result.run.executions.at(-1);
    throw Error([last?.item?.name, last?.response?.code, failure.source?.name, failure.error.name, failure.error.test].join(' - '));
  }
  // Exclude Mailpit helper calls. Only the backend's HTTP responses belong in examples.
  const executions = [...new Map(result.run.executions
    .filter(e => e.request.url.toString().startsWith(base + '/'))
    .map(e => [e.cursor.ref, e])).values()];
  assert.equal(executions.length,items.length);
  assert.equal(result.run.stats.assertions.total,items.length);
  for (const [index,execution] of executions.entries()) {
    const item = items[index];
    assert.equal(execution.item.name,item.name);
    const response = execution.response;
    assert.ok(response);
    const data = response.json().data;
    if (data?.timeline) {
      const ownPosts = [result.environment.get('postId'), result.environment.get('otherId')];
      assert.deepEqual(data.timeline.map(p => p.id).sort(),ownPosts.sort(),'Refusing to export unrelated posts');
      const main = data.timeline.find(p => p.id === result.environment.get('postId'));
      assert.equal(main.reactions[0].count,2);
    }
    if (data?.messages && item.name.includes('Chat A with B')) assert.equal(data.messages.length,2);
    saveExample(item,response);
  }
  counts.requests += items.length;
  counts.checks += result.run.stats.assertions.total;
  return result.environment;
}

assert.equal((await fetch(base + '/api/health')).status,200);
assert.equal((await fetch('http://127.0.0.1:8025/api/v1/info')).status,200,'Start local Mailpit');
const state = await run([setup,app,posts],environment);
await exchange(state);
const finalState = await run([chat,discussion,notices,votes,access,errors],state.toJSON());
const json = JSON.stringify(collection,null,2);
for (const key of ['password','tokenA','tokenB','tokenC']) {
  assert.ok(finalState.get(key) && !json.includes(finalState.get(key)),'Refusing to export credentials');
}
assert.ok(!/eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(json));
await writeFile(new URL('GraphQL-Assignment.postman_collection.json',import.meta.url),json+'\n');
for (const f of collection.item) console.log(f.name, f.item.length, 'saved examples');
console.log(counts);
