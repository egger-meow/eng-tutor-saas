import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
import * as dict from '../supabase/functions/_shared/word-lookup.ts'
let handler
globalThis.Deno={serve:h=>handler=h,env:{get:()=> 'fixture'}}
globalThis.EdgeRuntime={waitUntil:promise=>tasks.push(promise)}
const tasks=[],writes=[]
const client = {from:()=>({
  select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})}),
  upsert:async (row,options)=>{assert.deepEqual(options,{onConflict:'lookup_key',ignoreDuplicates:true});if(!writes.some(w=>w.lookup_key===row.lookup_key))writes.push(row)}
})}
const code=readFileSync('supabase/functions/word-lookup/index.ts','utf8')
const body=stripTypeScriptTypes(code.slice(code.indexOf('const corsHeaders')))
new Function('createClient',...Object.keys(dict),body)(()=>client,...Object.values(dict))
const call=async (word,context='sample')=>handler(new Request('https://mock.invalid/',{method:'POST',body:JSON.stringify({word,context})}))
globalThis.fetch=async url=>Response.json(url.includes('mymemory')?{responseData:{translatedText:'幾何校'}}:[{word:'geometry',meanings:[{partOfSpeech:'noun',definitions:[{definition:'Math.'}]}]}])
assert.equal((await call('geometry','other')).status,401)
assert.equal((await (await call('geometry')).json()).meaningZh,'幾何學')
assert.equal((await (await call('geometry')).json()).meaningZh,'幾何學')
await Promise.all(tasks)
assert.equal(writes.length,1)
globalThis.fetch=async (url,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))
const start=performance.now()
const alive=setTimeout(()=>{},6000)
assert.equal((await call('unreachable')).status,504)
assert.equal(writes.length,1)
globalThis.fetch=async ()=>Response.json([{word:'unreachable',meanings:[{partOfSpeech:'adjective',definitions:[{definition:'Cannot be reached.'}]}]}])
assert.equal((await (await call('unreachable')).json()).found,true)
await Promise.all(tasks)
assert.equal(writes.length,2)
console.log('verified authorization, reviewed meaning, cache write, timeout (ms), no cache poisoning',performance.now()-start)
clearTimeout(alive)
