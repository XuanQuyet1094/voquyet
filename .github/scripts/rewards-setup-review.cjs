'use strict';
const fs = require('node:fs');
const path = require('node:path');
const timeoutLine = /^ssh: connect to host .+ port .+: Connection timed out$/;

function sshTimeout(text) {
  return String(text).trim().split(/\r?\n/).some(line => timeoutLine.test(line.trim())) &&
    !/Permission denied|Host key verification failed|REMOTE HOST IDENTIFICATION HAS CHANGED|invalid format|Load key|Could not resolve hostname/i.test(text);
}

// A fixed failure receipt lets state and Telegram agree, without printing SSH output publicly.
function recordSshFailure(file, env = process.env, allowTimeout = true) {
  const slot = Number(env.ACCOUNT_SLOT);
  if (![1,2,3,4,5,6].includes(slot) || !/^\d{4}-\d{2}-\d{2}$/.test(env.RUN_DATE || '') ||
      !env.RUNNER_TEMP || !env.REPORT_PATH) throw new Error('Invalid SSH failure context');
  const raw = fs.readFileSync(file, 'utf8').slice(-65536);
  const folder = path.join(env.RUNNER_TEMP, 'rewards-private');
  fs.mkdirSync(folder, {recursive:true, mode:0o700});
  let safe = require('./rewards-runner.cjs').redactLog(raw, env);
  for (const name of ['AZDIGI_SSH_HOST','AZDIGI_SSH_USER','AZDIGI_SSH_PORT'])
    if (env[name]) safe = safe.split(env[name]).join('[REDACTED SSH]');
  fs.appendFileSync(path.join(folder, `setup-account-${slot}.log`), '\n[SSH] ' + safe + '\n', {mode:0o600});
  const timeout = allowTimeout && sshTimeout(raw);
  // Never overwrite a result from an already-started bot or a different failure stage.
  fs.writeFileSync(env.REPORT_PATH, JSON.stringify({accountId:slot, date:env.RUN_DATE, status:'failed',
    errorCode:timeout ? 'NETWORK_TIMEOUT' : 'SETUP_FAILED', initialBalance:null, finalBalance:null,
    pointsEarned:null, readingPoints:0, searchQuota:'unknown',
    diagnostic:{stage:'STARTING', errors:timeout ? ['TIMEOUT'] : []}}), {flag:'wx', mode:0o600});
  console.error(timeout ? 'SSH connection timed out. NETWORK_TIMEOUT recorded for daily recovery.' :
    'SSH setup failed; detailed log remains private.');
}

if (require.main === module) {
  if (process.argv[2] !== 'record-ssh') process.exitCode = 1;
  else try { recordSshFailure(process.argv[3], process.env, process.argv[4] === 'timeout'); }
  catch { console.error('SSH failure receipt could not be recorded; no recovery was authorized.'); process.exitCode = 1; }
}
