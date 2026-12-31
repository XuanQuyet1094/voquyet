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
// Check the dated triggers of historical one-day workflows. Any change needs a fresh review.
const archived = new Set([
  'morning-backup-2026-12-09.yml',
  'morning-backup-2026-12-10.yml',
  'morning-backup-2026-12-14.yml',
  'morning-backup-2026-12-15.yml',
  'morning-backup-2026-12-16.yml',
  'morning-backup-2026-12-17.yml',
  'reconcile-backup-2026-12-07.yml',
  'reconcile-backup-2026-12-08.yml',
  'reconcile-backup-2026-12-09.yml',
  'reconcile-backup-2026-12-10.yml',
  'reconcile-backup-2026-12-11.yml',
  'reconcile-backup-2026-12-12.yml',
  'reconcile-backup-2026-12-13.yml',
  'reconcile-backup-2026-12-14.yml',
  'reconcile-backup-2026-12-15.yml',
  'retry-backup-2026-12-03.yml',
  'retry-backup-2026-12-07.yml',
  'retry-backup-2026-12-08.yml',
  'retry-backup-2026-12-09.yml',
  'retry-backup-2026-12-10.yml',
  'retry-backup-2026-12-11.yml',
  'retry-backup-2026-12-12.yml',
  'retry-backup-2026-12-13.yml',
  'retry-backup-2026-12-14.yml',
  'retry-backup-2026-12-15.yml',
  'retry-backup-2026-12-16.yml',
]);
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
    } else if (archived.has(name)) {
      const date=name.slice(-14,-4),mode=name.split('-')[0];
      const trigger=s.split('\nenv:')[0].split('\non:')[1].trim().replace(/\s+/g,' ');
      const pathName='.github/workflows/'+name;
      if(date==='2026-12-03') {
        assert.equal(trigger,"push: paths: - '"+pathName+"'",name);
        assert.ok(s.includes("toISOString().slice(0,10) !== '"+date+"') process.exit(1)"),name);
      } else {
        assert.equal(trigger,"push: branches: [main] paths: ['"+pathName+"']",name);
        assert.ok(s.includes("if (s.dateVN(Date.now()) !== '"+date+"') return skip();"),name);
        assert.ok(s.includes("if (w.state !== 'active') return skip();"),name);
        assert.ok(s.includes("EVENT_SCHEDULE:s."+mode.toUpperCase()+", INPUT_MODE:'"+mode+"'"),name);
      }
      assert.ok(s.includes('INPUT_MODE: '+mode),name);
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


