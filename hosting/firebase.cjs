'use strict'
const backend=require('node:module').createRequire(require('node:path').resolve(__dirname,'../EmergencyBackend/package.json'))
function database(){
  const {initializeApp,cert}=backend('firebase-admin/app')
  const {getFirestore}=backend('firebase-admin/firestore')
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('Unexpected emulator configuration')
  const credentials=JSON.parse(Buffer.from(process.env.ERS_FIREBASE_B64,'base64').toString('utf8'))
  const projectId='emergency-response-11a1c'
  if(credentials.project_id!==projectId || credentials.client_email!=='ers-render-dispatch@'+projectId+'.iam.gserviceaccount.com')throw Error('Wrong Firebase identity')
  const db=getFirestore(initializeApp({projectId,credential:cert(credentials)}))
  delete process.env.ERS_FIREBASE_B64
  return db
}
module.exports={database}
