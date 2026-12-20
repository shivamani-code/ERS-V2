"use strict";
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { createHash } = require("node:crypto");

const PROJECT = "emergency-response-11a1c";
function database() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (host && !/^127\.0\.0\.1:\d+$/.test(host)) throw Error("Invalid emulator");
  const options = host ? {projectId:"demo-ers-private"} :
    {projectId:PROJECT, credential:applicationDefault()};
  return getFirestore(initializeApp(options));
}
function number(input) {
  if (typeof input !== "string") return null;
  const compact = input.replace(/[\s()-]/g, "");
  if (/^\d{10}$/.test(compact)) return "+91" + compact;
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
}
function triggerId(id) {
  return createHash("sha256").update("incoming_calls/" + id).digest("hex");
}
async function processCall(db, call, since) {
  // Use server create time, never a client-provided timestamp.
  if (!call.exists || call.createTime.toMillis() <= since ||
      call.readTime.toMillis() - call.createTime.toMillis() > 90000) return "ignored_old";
  if (call.get("test") === true) return "test_received";
  const occurred = call.get("occurred_at");
  if (occurred && call.readTime.toMillis() - occurred.toMillis() > 90000) return "ignored_old";
  const caller = number(call.get("caller_number"));
  if (!caller) return "invalid_caller";
  const target = call.get("paired_uid");
  const trigger = db.collection("app_triggers").doc(triggerId(call.id));
  return db.runTransaction(async tx => {
    if ((await tx.get(trigger)).exists) return "duplicate";
    // Caller numbers are self-reported. Only trusted backend writes may
    // specify a paired test device. Never broadcast to ambiguous matches.
    let query = db.collection("users").where("phone","==",caller);
    if (target) {
      if (!call.get("paired_test") || !/^[a-zA-Z0-9_-]{8,128}$/.test(target)) return "invalid_pairing";
      query = query.where("device_token","==",target);
    }
    const users = await tx.get(query.limit(2));
    if (users.size !== 1) return users.empty ? "no_match" : "ambiguous_match";
    const user = users.docs[0];
    if (user.get("device_token") !== user.id || user.get("user_id") !== user.id ||
        (target && target !== user.id)) return "invalid_profile";
    tx.create(trigger, {
      device_token:user.id, action:"SEND_LOCATION", status:"pending",
      timestamp:FieldValue.serverTimestamp(), paired_test:!!target
    });
    return "trigger_created";
  });
}
async function start(db,onReady=()=>{}) {
  // A server read provides a clock boundary even when the PC clock is skewed.
  const since = (await db.collection("incoming_calls").limit(1).get()).readTime;
  const query = db.collection("incoming_calls").where("timestamp",">",since);
  let ready = false;
  const unsubscribe = query.onSnapshot(snapshot => {
    if (!ready) { ready = true; onReady(); console.log("listener_ready"); }
    for (const change of snapshot.docChanges()) {
      if (change.type !== "added") continue;
      processCall(db,change.doc,since.toMillis()).then(async result=>{
        if (result!=="duplicate" && change.doc.get("gateway_uid")) await change.doc.ref.update({outcome:result,processed_at:FieldValue.serverTimestamp()});
        console.log(result);
      })
        .catch(err=>console.error("call_failed",Number(err.code)||"unknown"));
    }
  }, error => {
    console.error("listener_failed",Number(error.code)||"unknown");
    process.exit(1);
  });
  return unsubscribe;
}
if (require.main === module) {
  const db = database();
  start(db).then(stop => {
    const shutdown = async () => { stop(); await db.terminate(); process.exit(0); };
    process.once("SIGINT",shutdown);
    process.once("SIGTERM",shutdown);
  }).catch(error => {
    console.error("backend_start_failed",Number(error.code)||"check credentials and connection");
    process.exit(1);
  });
}
module.exports = {database, start, processCall, triggerId, number};
