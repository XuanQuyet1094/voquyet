'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {sourceRepository} = require('./rewards-operations.cjs');
test('source is separate from state and malformed references are refused', () => {
  assert.equal(sourceRepository({REWARDS_SOURCE_REPO:'example/source', REWARDS_PRIVATE_REPO:'example/state'}),'example/source');
  assert.throws(()=>sourceRepository({REWARDS_SOURCE_REPO:'example/state', REWARDS_PRIVATE_REPO:'example/state'}));
  assert.throws(()=>sourceRepository({REWARDS_SOURCE_REPO:'https://invalid.example/source'}));
});
test('group 2 schedules are limited to three authorized daily runs and isolated state', () => {
  const dir = path.join(__dirname,'../workflows');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.yml') && n!=='automation-checks.yml')) {
    const s = fs.readFileSync(path.join(dir,name),'utf8');
    if(name==='run-rewards.yml') {
      assert.match(s,/vars.REWARDS_GROUP2_ENABLED == 'true'/,name);
      assert.doesNotMatch(s,/^  push:/m,name);
      const crons=[...s.matchAll(/cron: '([^']+)'/g)].map(m=>m[1]);
      assert.deepEqual(crons,['17 18 * * *','37 4 * * *','17 8 * * *']);
      assert.match(s,/workflow_dispatch:/);
    } else if(name==='authorized-six-20261128.yml') {
      assert.doesNotMatch(s,/^  schedule:/m,name);
      assert.match(s,/paths: \['.github\/workflows\/authorized-six-20261128.yml'\]/,name);
      assert.match(s,/INPUT_MODE: morning/,name);
    } else if(['retry-backup-2026-11-30.yml','retry-backup-2026-12-01.yml','morning-backup-2026-12-02.yml','retry-backup-2026-12-02.yml','morning-backup-2026-12-03.yml'].includes(name)) {
      const expectedMode=name.startsWith('morning-')?'morning':'retry';
      const expectedDate=name.slice((expectedMode+'-backup-').length,-4);
      // Previously authorized one-day fallback: allow only its own file push,
      // original date/window validation and enabled primary/group 2 workflow.
      assert.doesNotMatch(s,/^  (schedule|workflow_dispatch):/m,name);
      assert.match(s,/branches: \[main\]/,name);
      assert.ok(s.includes("paths: ['.github/workflows/"+name+"']"),name);
      assert.ok(s.includes('INPUT_MODE: '+expectedMode),name);
      assert.ok(s.includes("w.state !== 'active' || s.dateVN(Date.now()) !== '"+expectedDate+"'"),name);
      assert.ok(s.includes("await s.plan({...process.env, GITHUB_EVENT_NAME: 'schedule', EVENT_SCHEDULE: s."+expectedMode.toUpperCase()+", INPUT_MODE: '"+expectedMode+"'})"),name);
      assert.match(s,/group: rewards-accounts-1-6/,name);
      assert.match(s,/vars.REWARDS_GROUP2_ENABLED == 'true'/,name);
    } else {
      assert.doesNotMatch(s,/^  (push|schedule):/m,name);
      const manualOnly=['preflight-only.yml','inet-network-check.yml','telegram-account1-report-only.yml','daily-set-test.yml'];
      if(!manualOnly.includes(name))assert.match(s,/vars.REWARDS_GROUP2_ENABLED == 'true'/,name);
      else assert.match(s,/workflow_dispatch:/,name);
    }
    assert.doesNotMatch(s,/REWARDS_PRIVATE_REPO: \$\{\{ secrets.REWARDS_PRIVATE_REPO \}\}/,name);
    assert.doesNotMatch(s,/repository: \$\{\{ secrets.REWARDS_PRIVATE_REPO \}\}/,name);
  }
});
test('Telegram labels group 2 without exposing credentials', async () => {
  const {telegram} = require('./rewards-runner.cjs');
  let sent;
  await telegram('Synthetic report',{REWARDS_GROUP_LABEL:'group2',TELEGRAM_BOT_TOKEN:'fixture',TELEGRAM_CHAT_ID:'fixture'},async (_url,options)=>{
    sent=JSON.parse(options.body);return {ok:true,json:async()=>({ok:true})};
  });
  assert.equal(sent.text,'👥 <b>NHÓM 2</b>\nSynthetic report');
});


