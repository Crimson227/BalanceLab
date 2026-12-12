const { snake } = require('./worker.cjs'),
  Cocos = require('./game/cocos.cjs');
const fs = require('fs'),
  assert = require('node:assert/strict');
const rows = [];
for (const policy of ['dense', 'sparse', 'bot'])
  for (let seed = 10042; seed < 10074; seed++) {
    const job = { seed, policy, n: 200, params: { value: 1 } };
    const html = snake(job),
      cocos = snake(job, Cocos);
    if (policy !== 'bot') assert.deepEqual(html, cocos);
    else assert(cocos[199].length > html[199].length);
    rows.push({ policy, seed, html: html[199], cocos: cocos[199] });
  }
fs.writeFileSync('runs/versions.json', JSON.stringify(rows));
for (const k of ['html', 'cocos'])
  console.log(k, rows.slice(64).reduce((s, x) => s + x[k].length, 0) / 32);
