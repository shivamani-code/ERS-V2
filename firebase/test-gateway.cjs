const assert = require("node:assert/strict");
const auth = "http://127.0.0.1:9499";
const db = "projects/demo-ers-private/databases/(default)/documents";
const phoneNumber = "+14155550176";
async function post(path, body, token) {
  const response = await fetch(path, {method:"POST", headers:{"Content-Type":"application/json",
    ...(token ? {Authorization:"Bearer "+token} : {})}, body:JSON.stringify(body)});
  return response;
}
async function run() {
  const account = auth+"/identitytoolkit.googleapis.com/v1/accounts:";
  const {localId:uid,idToken} = await (await post(account+"signUp?key=demo",{returnSecureToken:true})).json();
  assert.ok(uid && idToken);
  const api="http://127.0.0.1:8481/v1/"+db;
  const write = (owner,phone,token) => post(api+":commit",{writes:[{
    update:{name:db+"/users/"+owner,fields:{
      user_id:{stringValue:owner},phone:{stringValue:phone},name:{stringValue:"Test Citizen"},
      device_token:{stringValue:uid},last_location:{nullValue:null},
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
  const user=db+"/users/"+uid;
  const trigger=db+"/app_triggers/test"+uid;
  const serverTime=fieldPath=>({fieldPath,setToServerValue:"REQUEST_TIME"});
  const commit=(writes,token=idToken)=>post(api+":commit",{writes},token);
  const issue=(age)=>commit([{update:{name:trigger,fields:{
    status:{stringValue:"pending"},device_token:{stringValue:uid},action:{stringValue:"SEND_LOCATION"},
    timestamp:{timestampValue:new Date(Date.now()-age).toISOString()}}}}],"owner");
  function share(auto, lat=0) {
    const fields={lat:{doubleValue:lat},lng:{doubleValue:0},accuracy:{doubleValue:12},trigger_id:auto?{stringValue:"test"+uid}:{nullValue:null}};
    const writes=[
      {update:{name:user,fields:{last_location:{mapValue:{fields}}}},updateMask:{fieldPaths:["last_location"]},updateTransforms:[serverTime("last_location.time")]},
      {update:{name:user+"/private_locations/"+require("node:crypto").randomUUID(),fields},updateTransforms:[serverTime("time")]}];
    if(auto)writes.push({update:{name:trigger,fields:{status:{stringValue:"completed"}}},updateMask:{fieldPaths:["status"]}});
    return commit(writes);
  }
  assert.equal((await share(false)).status,200);
  assert.equal((await share(false,200)).status,403);
  assert.equal((await issue(130000)).status,200);
  assert.equal((await share(true)).status,403);
  assert.equal((await issue(1000)).status,200);
  const filters=[["device_token",uid],["status","pending"],["action","SEND_LOCATION"]].map(([fieldPath,stringValue])=>({fieldFilter:{field:{fieldPath},op:"EQUAL",value:{stringValue}}}));
  const query=token=>post(api+":runQuery",{structuredQuery:{from:[{collectionId:"app_triggers"}],where:{compositeFilter:{op:"AND",filters}}}},token);
  assert.equal((await query(idToken)).status,200);
  const other=(await (await post(account+"signUp?key=demo",{returnSecureToken:true})).json()).idToken;
  assert.equal((await query(other)).status,403);
  assert.equal((await share(true)).status,200);
  assert.equal((await share(true)).status,403);
  assert.equal((await commit([{update:{name:db+"/locations/public",fields:{}}}])).status,403);
  const getDoc=(path,token)=>fetch(api+path,{headers:{Authorization:"Bearer "+token}});
  const creds={email:"operator@example.test",password:require("node:crypto").randomUUID(),returnSecureToken:true};
  assert.equal((await post(account+"signUp?key=demo",creds)).status,200);
  const login=await post(account+"signInWithPassword?key=demo",creds);
  assert.equal(login.status,200);
  const {localId:relay,idToken:jwt}=await login.json();
  const role=db+"/gateway_devices/"+relay;
  const grant=(token,enabled)=>commit([{update:{name:role,fields:{enabled:{booleanValue:enabled}}}}],token);
  const send=(operator=relay)=>{
    const event=require("node:crypto").randomUUID();
    return commit([{update:{name:db+"/incoming_calls/"+operator+"_"+event,fields:{
      gateway_uid:{stringValue:operator},event_id:{stringValue:event},test:{booleanValue:true},
      caller_number:{stringValue:"+14155550192"},occurred_at:{timestampValue:new Date().toISOString()}}},
      updateTransforms:[serverTime("timestamp")]}],jwt);
  };
  assert.equal((await grant(jwt,true)).status,403);
  assert.equal((await send()).status,403);
  assert.equal((await grant("owner",true)).status,200);
  assert.equal((await getDoc("/gateway_devices/"+relay,jwt)).status,200);
  assert.equal((await getDoc("/gateway_devices/"+uid,jwt)).status,403);
  assert.equal((await getDoc("/users/"+uid,jwt)).status,403);
  assert.equal((await send(uid)).status,403);
  assert.equal((await send()).status,200);
  assert.equal((await grant("owner",false)).status,200);
  assert.equal((await send()).status,403);
  console.log("PASS password login, role, isolation, submission and revocation");
  const eventId=require("node:crypto").randomUUID();
  const path="/incoming_calls/"+uid+"_"+eventId;
  const submit=(token,age=0,extra={})=>commit([{update:{name:db+path,fields:{
    event_id:{stringValue:eventId},gateway_uid:{stringValue:uid},caller_number:{stringValue:"+14155550192"},
    occurred_at:{timestampValue:new Date(Date.now()-age).toISOString()},test:{booleanValue:true},...extra}},
    updateTransforms:[serverTime("timestamp")]}],token);
  const enable=token=>commit([{update:{name:db+"/gateway_devices/"+uid,fields:{enabled:{booleanValue:true}}}}],token);

  assert.equal((await getDoc("/gateway_devices/"+uid,idToken)).status,404);
  assert.equal((await enable(idToken)).status,403);
  assert.equal((await submit(idToken)).status,403);
  assert.equal((await enable("owner")).status,200);
  assert.equal((await getDoc(path,idToken)).status,404);
  assert.equal((await submit(other)).status,403);
  assert.equal((await submit(idToken,120000)).status,403);
  assert.equal((await submit(idToken,0,{paired_uid:{stringValue:uid}})).status,403);
  assert.equal((await submit(idToken)).status,200);
  assert.equal((await submit(idToken)).status,403);
  assert.equal((await getDoc(path,other)).status,403);
  assert.equal((await getDoc(path,idToken)).status,200);
  console.log("PASS gateway approval, owner read, fresh create, expired, duplicate and unauthorized requests");
  console.log("PASS registration, profile isolation, diagnostics, manual upload, scoped automatic query, stale and duplicate rejection, public write denied");
}
run().catch(e=>{console.error(e.stack);process.exitCode=1});
