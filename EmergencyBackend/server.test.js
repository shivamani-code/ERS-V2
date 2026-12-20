"use strict";
const assert = require("node:assert/strict");
const { FieldValue } = require("firebase-admin/firestore");
const { database, start, processCall, triggerId, number } = require("./server");
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function run() {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,"127.0.0.1:8381");
  const db=database();
  const uid="demoCitizenOne";
  const phone="+14155550192";
  const contacts=db.collection("users");
  const calls=db.collection("incoming_calls");
  const triggers=db.collection("app_triggers");
  const trigger=call=>triggers.doc(triggerId(call.id));
  const profile=id=>contacts.doc(id).set({device_token:id,user_id:id,phone});
  const add=(extras={})=>calls.add({caller_number:phone,timestamp:FieldValue.serverTimestamp(),...extras});
  let stop;
  try {
    assert.equal(number("98765 43210"),"+919876543210");
    assert.equal(number("invalid"),null);
    await profile(uid);
    const old=await add();
    stop=await start(db);
    await pause(350);
    const fresh=await add();
    const ref=trigger(fresh);
    for (let i=0;i<60 && !(await ref.get()).exists;i++) await pause(100);
    const t=await ref.get();
    assert.equal(t.get("action"),"SEND_LOCATION");
    assert.equal(t.get("device_token"),uid);
    assert.equal(t.get("status"),"pending");
    assert.equal((await trigger(old).get()).exists,false);
    assert.equal(await processCall(db,await fresh.get(),0),"duplicate");
    assert.equal(await processCall(db,await fresh.get(),Date.now()+1000),"ignored_old");
    await profile("demoCitizenTwo");
    const ambiguous=await add();
    assert.equal(await processCall(db,await ambiguous.get(),0),"ambiguous_match");
    const paired=await add({paired_uid:uid,paired_test:true});
    for (let i=0;i<60 && !(await trigger(paired).get()).exists;i++) await pause(100);
    assert.equal((await trigger(paired).get()).get("device_token"),uid);
    assert.equal((await triggers.get()).size,2);
    console.log("PASS listener dispatch, old event, duplicate, ambiguous number and paired call");
  } finally { if(stop)stop(); await db.terminate(); }
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
