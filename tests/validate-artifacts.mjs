import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
const collection = JSON.parse(readFileSync('postman/SocialApp_Assignment.postman_collection.json', 'utf8'));
const environment = JSON.parse(readFileSync('postman/SocialApp_Local.postman_environment.json', 'utf8'));
assert.equal(collection.info.schema, 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json');
assert.equal(collection.item.length, 3);
assert.equal(collection.item[0].name, 'Social App - New Assignment');
assert.equal(collection.item[0].item.length, 8);
const known = new Set(environment.values.map(v => v.key));
let requests = 0;
const walk = items => items.forEach(item => {
  if (item.item) return walk(item.item);
  requests++;
  assert.ok(item.request.method && item.request.url.startsWith('{{baseUrl}}/api/'));
  if (item.request.body) JSON.parse(item.request.body.raw);
  for (const match of JSON.stringify(item.request).matchAll(/\{\{(\w+)\}\}/g)) assert.ok(known.has(match[1]), `Missing variable ${match[1]}`);
  item.event.forEach(event => new Script(event.script.exec.join('\n')));
});
walk([collection.item[0]]);
for (const value of environment.values) if (value.key !== 'baseUrl') assert.equal(value.value, '', `Committed secret or identity: ${value.key}`);
const files = root => readdirSync(root, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(`${root}/${entry.name}`) : [`${root}/${entry.name}`]);
const source = [...files('src'), ...files('course-examples')].map(file => readFileSync(file, 'utf8')).join('\n');
const map = readFileSync('docs/QUESTION_MAP.md', 'utf8');
for (let q = 1; q <= 43; q++) {
  assert.match(source, new RegExp(`// Question ${q}:`));
  assert.ok(map.includes(`| ${q} |`));
}
console.log(`Validated ${requests} Postman requests, 8 folders, empty environment secrets, scripts, and all 43 question references.`);

const assignment2 = JSON.parse(readFileSync('postman/Assignment2_Posts_Comments.postman_collection.json', 'utf8'));
const assignment2Env = JSON.parse(readFileSync('postman/Assignment2_Local.postman_environment.json', 'utf8'));
assert.equal(assignment2.info.schema, collection.info.schema);
assert.equal(assignment2.item.length, 1);
assert.deepEqual(assignment2.item[0], collection.item[1]);
assert.equal(assignment2.item[0].name, 'Assignment 2 - Posts & Comments CRUD');
assert.equal(assignment2.item[0].item.length, 5);
known.clear();
for (const { key, value } of assignment2Env.values) {
  known.add(key);
  if (!['baseUrl', 'missingId'].includes(key)) assert.equal(value, '', `Committed Assignment 2 value: ${key}`);
}
requests = 0;
walk(assignment2.item);
assert.equal(requests, 51);
const assignment2Map = readFileSync('docs/ASSIGNMENT2_QUESTION_MAP.md', 'utf8');
for (let q = 1; q <= 10; q++) {
  assert.match(source, new RegExp(`// Assignment 2 - Question ${q}:`));
  assert.ok(assignment2Map.includes(`| ${q} |`));
}
console.log(`Validated ${requests} Assignment 2 requests, 5 folders, environment, scripts, and all 10 question references.`);

const assignment3 = JSON.parse(readFileSync('postman/Assignment3_SocialApp.postman_collection.json', 'utf8'));
const assignment3Env = JSON.parse(readFileSync('postman/Assignment3_Local.postman_environment.json', 'utf8'));
assert.equal(assignment3.info.schema, collection.info.schema);
assert.equal(assignment3.item.length, 1);
assert.deepEqual(assignment3.item[0], collection.item[2]);
assert.deepEqual(assignment3.item[0].item.map(folder => folder.item.length), [13, 13, 7, 11, 7]);
const runtimeVars = new Set(assignment3.item[0].item.flatMap(folder => folder.item.flatMap(item =>
  item.event.flatMap(event => event.script.exec.flatMap(line =>
    [...line.matchAll(/pm\.collectionVariables\.set\("(\w+)"/g)].map(match => match[1]))))));
for (const { key, value } of assignment3Env.values) {
  if (key !== 'baseUrl') assert.equal(value, '', `Committed Assignment 3 value: ${key}`);
  runtimeVars.add(key);
}
for (const folder of assignment3.item[0].item) for (const { request, event } of folder.item) {
  assert.match(request.url, /^\{\{baseUrl\}\}\/api\//);
  for (const [, key] of JSON.stringify(request).matchAll(/\{\{(\w+)\}\}/g)) assert.ok(runtimeVars.has(key), `Missing variable ${key}`);
  if (request.body?.mode === 'raw' && request.header.some(({ value }) => value === 'application/json')) JSON.parse(request.body.raw);
  if (request.body?.mode === 'formdata') assert.deepEqual(request.body.formdata, [{ key: 'file', type: 'file', src: null }]);
  for (const { script } of event) new Script(script.exec.join('\n'));
}
console.log('Validated 51 Assignment 3 requests, 5 folders, environment, and scripts.');
const assignment3Map = readFileSync('docs/ASSIGNMENT3_COURSE_AUDIT.md', 'utf8');
assert.deepEqual([...assignment3Map.matchAll(/^\| (\d+) \|.*\.mkv`/gm)].map(match => Number(match[1])),
  Array.from({ length: 59 }, (_, index) => index + 1));
console.log('Validated all 59 Assignment 3 question references.');

// Question 1 - GraphQL collection and local socket test page
const social = JSON.parse(readFileSync('postman/Social-App.postman_collection.json', 'utf8'));
const local = JSON.parse(readFileSync('postman/Local.postman_environment.json', 'utf8'));
assert.equal(social.info.schema, collection.info.schema);
assert.equal(social.item.length, 9);
const variables = new Map(local.values.map(v => [v.key, v.value]));
for (const [key, value] of variables) {
  if (!['baseUrl', 'graphqlUrl'].includes(key)) assert.equal(value, '');
}
const socialRequests = social.item.flatMap(folder => folder.item);
assert.equal(socialRequests.length, 57);
for (const { request, event } of socialRequests) {
  for (const [, key] of JSON.stringify(request).matchAll(/\{\{(\w+)\}\}/g)) assert.ok(variables.has(key), key);
  if (request.body) JSON.parse(request.body.raw);
  for (const { script } of event) new Script(script.exec.join('\n'));
}
const page = readFileSync('postman/chat.html', 'utf8');
new Script(page.match(/<script>([\s\S]+?)<\/script>/)[1]);
console.log('Validated 57 social requests, 9 folders, local variables and chat script syntax.');
