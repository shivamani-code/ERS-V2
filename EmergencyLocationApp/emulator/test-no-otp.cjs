const assert = require("node:assert/strict");
const auth = "http://127.0.0.1:9299";
const db = "projects/demo-ers-no-otp/databases/(default)/documents";
const phoneNumber = "+14155550123";
async function post(path, body, token) {
  const response = await fetch(path, {method:"POST", headers:{"Content-Type":"application/json",
    ...(token ? {Authorization:"Bearer "+token} : {})}, body:JSON.stringify(body)});
  return response;
}
async function run() {
  const account = auth+"/identitytoolkit.googleapis.com/v1/accounts:";
  const {localId:uid,idToken} = await (await post(account+"signUp?key=demo",{returnSecureToken:true})).json();
  assert.ok(uid && idToken);
  const api="http://127.0.0.1:8281/v1/"+db;
  const write = (owner,phone,token) => post(api+":commit",{writes:[{
    update:{name:db+"/users/"+owner,fields:{
      user_id:{stringValue:owner},phone:{stringValue:phone},name:{stringValue:"Test Citizen"},
      device_token:{stringValue:require("node:crypto").randomUUID()},last_location:{nullValue:null},
      location_sharing:{booleanValue:false}}},
    updateTransforms:[{fieldPath:"created_at",setToServerValue:"REQUEST_TIME"}]}]},token);
  assert.equal((await write(uid,phoneNumber,null)).status,403);
  assert.equal((await write(uid, "invalid",idToken)).status,403);
  assert.equal((await write("another-user",phoneNumber,idToken)).status,403);
  const diagnostic = (owner, token, fields = {}) => post(api+":commit",{writes:[{
    update:{name:db+"/users/"+owner+"/diagnostics/"+require("node:crypto").randomUUID(),fields},
    updateTransforms:[{fieldPath:"timestamp",setToServerValue:"REQUEST_TIME"}]}]},token);
  assert.equal((await diagnostic(uid,idToken)).status,403);
  const get = () => fetch(api+"/users/"+uid,{headers:{Authorization:"Bearer "+idToken}});
  if ((await get()).status===404) assert.equal((await write(uid,phoneNumber,idToken)).status,200);
  assert.equal((await get()).status,200);
  assert.equal((await write(uid,phoneNumber,idToken)).status,403);
  assert.equal((await fetch(api+"/users/"+uid)).status,403);
  assert.equal((await diagnostic(uid,idToken)).status,200);
  assert.equal((await diagnostic(uid,null)).status,403);
  assert.equal((await diagnostic("other",idToken)).status,403);
  assert.equal((await diagnostic(uid,idToken,{latitude:{doubleValue:1}})).status,403);
  console.log("PASS: scoped diagnostics, anonymous registration, owner read, denied unauthenticated access, invalid phone, foreign UID and overwrite");
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
