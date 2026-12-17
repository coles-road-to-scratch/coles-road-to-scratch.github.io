// Passwords are used only for local portable copies. Never save a key or a password.
const sealedFormat='road-to-scratch-encrypted-1'
export function encodeBytes(buffer){
 const bytes=new Uint8Array(buffer)
 let str=''
 for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(str)
}
export const readBytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
export async function backupKey(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function sealBackup(json,password){
 if(password.trim().length<12)throw Error('Use at least 12 characters. Choose a long unique passphrase.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},await backupKey(password,salt),new TextEncoder().encode(json))
 return JSON.stringify({format:sealedFormat,salt:encodeBytes(salt),iv:encodeBytes(iv),data:encodeBytes(bytes)})
}
export async function openBackup(json,password){
 const input=JSON.parse(json)
 if(input?.format!==sealedFormat)return json
 if(!password)throw Error('Enter the passphrase for this encrypted backup.')
 try{
  const salt=readBytes(input.salt),iv=readBytes(input.iv)
  if(salt.length!==16||iv.length!==12)throw Error()
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await backupKey(password,salt),readBytes(input.data))
  return new TextDecoder().decode(plain)
 }catch{throw Error('Could not decrypt. Check the passphrase and file. Nothing was replaced.')}
}
export function compareCopies(current,incoming,keys){
 // IDs and actual content matter even when two copies have equal row counts.
 return keys.map(k=>{
  const incomingById=new Map(incoming[k].map(x=>[x.id,x]))
  let missing=0,changed=0
  for(const row of current[k]){
   const other=incomingById.get(row.id)
   if(!other)missing++
   else if(JSON.stringify(row)!==JSON.stringify(other))changed++
  }
  return [k,current[k].length,incoming[k].length,missing,changed]
 })
}

