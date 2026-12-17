// Google libraries are requested only after an explicit connection action.
const driveFile='https://www.googleapis.com/auth/drive.file'
export function canConnect(){
 return location.protocol==='https:'||location.protocol==='http:'&&['localhost','127.0.0.1'].includes(location.hostname)
}
const libraries=new Map()
function googleLibrary(src){
 if(!canConnect())return Promise.reject(Error('Open the hosted edition to connect.'))
 if(!libraries.has(src)){
  const p=new Promise((resolve,reject)=>{
   const el=document.createElement('script')
   const fail=()=>{el.remove();libraries.delete(src);reject(Error('Google could not load. Check connectivity or browser restrictions and retry.'))}
   const timer=setTimeout(fail,20000)
   el.src=src;el.async=true;el.referrerPolicy='strict-origin'
   el.onload=()=>{clearTimeout(timer);resolve()}
   el.onerror=()=>{clearTimeout(timer);fail()}
   document.head.append(el)
  })
  libraries.set(src,p)
 }
 return libraries.get(src)
}
export const loadGoogle=()=>googleLibrary('https://accounts.google.com/gsi/client')
export function authorize(clientId){
 return new Promise((resolve,reject)=>{
  const fail=()=>reject(Error('Google sign-in was cancelled or blocked. Allow the sign-in popup, verify your client settings and try again.'))
  const client=google.accounts.oauth2.initTokenClient({
   client_id:clientId,scope:driveFile,include_granted_scopes:false,
   callback:r=>{
    if(!r||r.error||!r.access_token||!(+r.expires_in>60)||!google.accounts.oauth2.hasGrantedAllScopes(r,driveFile))return fail()
    resolve({value:r.access_token,until:Date.now()+(Number(r.expires_in)-45)*1000})
   },error_callback:fail
  })
  client.requestAccessToken({prompt:'select_account'})
 })
}
export async function chooseWorkbook(config,token,developerKey){
 await googleLibrary('https://apis.google.com/js/api.js')
 await new Promise((resolve,reject)=>{
  const fail=()=>reject(Error('Picker did not load. Check the Picker API and web restrictions.'))
  gapi.load('picker',{callback:resolve,onerror:fail,timeout:18000,ontimeout:fail})
 })
 return new Promise((resolve,reject)=>{
  const picker=google.picker
  const view=new picker.DocsView(picker.ViewId.SPREADSHEETS)
  const browser=new picker.PickerBuilder().setOrigin(location.origin)
   .setAppId(config.clientId.split('-')[0]).setDeveloperKey(developerKey)
   .setOAuthToken(token).addView(view).setTitle('Choose the private sync Sheet')
   .setCallback(r=>{
    if(r.action===picker.Action.PICKED){
     browser.setVisible(false)
     if(r.docs?.length===1&&r.docs[0].id===config.id)return resolve()
     reject(Error('The selected file did not match your setup link. No records were sent.'))
    }else if(r.action===picker.Action.CANCEL)reject(Error('Selection cancelled. Use Choose Sheet when ready.'))
    else if(r.action==='error')reject(Error('Picker access failed. Verify the project and restrictions.'))
   }).build()
  browser.setVisible(true)
 })
}
export function revokeGoogle(token){
 return new Promise((resolve,reject)=>{
  google.accounts.oauth2.revoke(token,r=>r.successful?resolve():reject(Error('Google could not confirm revocation. Remove the app from Google Account → Third-party connections.')))
 })
}

