'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {telegram}=require('./rewards-runner.cjs');
test('Telegram rejection logs contain fixed reason labels and preserve definite rejection',async()=>{
 const original=console.error, lines=[];
 console.error=(s)=>lines.push(s);
 try {
  for(const [description,label] of [['Forbidden: bot was blocked by the user','BOT_BLOCKED'],["Bad Request: can't parse entities",'INVALID_FORMAT'],['secret-user@example.com token-private','OTHER_REJECTION']]){
   await assert.rejects(telegram('test',{TELEGRAM_BOT_TOKEN:'token-private',TELEGRAM_CHAT_ID:'123'},async()=>({ok:false,status:403,json:async()=>({ok:false,error_code:403,description})})),e=>e.definitelyNotDelivered===true);
   assert.ok(lines.at(-1).includes('reason='+label));
  }
  assert.ok(lines.every(l=>!l.includes('token-private')&&!l.includes('secret-user')&&!l.includes('123')));
 } finally {console.error=original;}
});
