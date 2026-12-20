"use strict";
const {database,start}=require("./server");
const path=require("node:path");
if(process.env.FIRESTORE_EMULATOR_HOST)throw Error("Open a shell without emulator settings.");
const file=process.env.GOOGLE_APPLICATION_CREDENTIALS || path.join(process.env.LOCALAPPDATA,"ERS-demo-runtime","cloud","auth","application_default_credentials.json");
if(!require("node:fs").existsSync(file)) throw Error("Sign into the ERS Google Cloud configuration first.");
process.env.GOOGLE_APPLICATION_CREDENTIALS=file;
process.argv[2]=String(process.pid);
const db=database();
start(db).then(stop=>{
  require("./monitor/cloud");
  process.once("SIGINT",async()=>{stop();await db.terminate();process.exit(0)});
}).catch(()=>{console.error("Could not start ERS. Check Google Cloud sign-in and network.");process.exit(1)});
