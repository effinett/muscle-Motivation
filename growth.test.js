const test = require('node:test')
const assert = require('node:assert/strict')
const estimate = require('./targets')
const trend = require('./trend-review')
const draft = require('./onboarding-draft')
const {parse} = require('./api/growth')
const input = {gender:'male',age:35,heightCm:180.34,weight:185,training:4,duration:45,intensity:'high',goal:'fatloss',stepMult:1.2}
test('adult baseline agrees with the calculator and onboarding browser check',()=>{
  assert.equal(estimate(input).targetCals,1930)
  for(const change of [{age:17},{age:25.5},{weight:NaN},{bodyfat:0},{training:-1},{goal:'unknown'},{intensity:'other'},{weight:105}]){
    assert.throws(()=>estimate({...input,...change}))
  }
})
test('macro energy reconciles across valid estimates and floors cannot reverse a deficit',()=>{
  let accepted=0
  for(const gender of ['female','male'])
  for(const goal of ['fatloss','muscle','recomp'])
  for(const weight of [100,150,185,280,400,600])
  for(const bodyfat of [null,15,20,28,55])
  for(const training of [0,2,4,6]){
    let r
    try { r=estimate({...input,gender,goal,weight,bodyfat,training}) }
    catch(e){assert.match(e.message,/suitable estimate/);continue}
    const {proteinG,fatG,carbG}=r.macros
    assert.ok(Math.abs(4*proteinG+9*fatG+4*carbG-r.targetCals)<=2)
    if(goal!=='muscle') assert.ok(r.targetCals<r.tdee)
    accepted++
  }
  assert.ok(accepted>400)
})
test('partially answered steps do not auto-complete when fields have defaults',()=>{
  const a={age:35,gender:'male',height_cm:175,weight_lbs:180,goal:'fatloss',timeline:'steady',activity_level:1.2,training_days:0,intensity:'high',password:'secret'}
  for(let step=1;step<=5;step++){
    const d=draft.readDraft(draft.serializeDraft(a,step,100),100)
    assert.equal(draft.isComplete(d),step===5)
    assert.equal(d.answers.intensity,'high')
    assert.equal(d.answers.password,undefined)
  }
})
test('lead consent requires actual booleans and SMS requires a phone number',()=>{
  const b={version:1,email:' Person@EXAMPLE.org ',source:'guide',mail:'false'}
  assert.equal(parse(b).addr,'person@example.org')
  assert.equal(parse(b).mail,false)
  assert.equal(parse({...b,sms:true}),null)
  assert.equal(parse({...b,source:'calculator',goal:'recomp',results:[1800,250,100,0]}),null)
  assert.equal(parse({...b,sms:true,phone:'(845) 555-0100'}).mobile,'8455550100')
})
test('trend excludes missing days and only estimates maintenance with steady weight',()=>{
  const days=Array.from({length:28},(_,i)=>i)
  const weights=days.map(logged_on=>({logged_on,weight_lbs:180}))
  const food=days.map(date=>({date,calories:2000}))
  const profile={age:35,goal:'fatloss',target_calories:2000}
  assert.equal(trend(days,weights,food,profile).maintenance,2000)
  assert.equal(trend(days,weights,food.slice(1),profile),null)
  assert.equal(trend(days,weights.slice(5),food,profile),null)
  assert.equal(trend(days,weights.map(w=>({...w,weight_lbs:180-w.logged_on*.1})),food,profile).maintenance,null)
})

const vm = require('node:vm')
const fs = require('node:fs')
function fakeApi({external=true,mailOk=true,admin=false,aal='aal2',failStorage=false,withdraw=false,mailResponses=[],clock=Date}={}) {
  const calls=[]
  const env={MM_RATE_SECRET:'test',SUPABASE_URL:'https://qa.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',
    MM_LEAD_ADMINS:admin?'tester':'',MM_FROM:'qa@example.org'}
  if (external) Object.assign(env,{RESEND_API_KEY:'fixture',MM_GROWTH_MAIL:'enabled'})
  if (withdraw) Object.assign(env,{MM_FOLLOW_SECRET:'a.'+Buffer.from(JSON.stringify({sub:'tester',aal})).toString('base64url')+'.b',MM_POSTAL_ADDRESS:'fixture'})
  const context={Date:clock,setTimeout,process:{env},Buffer,AbortSignal,module:{},require:name=>{
    if (name==='node:crypto') return require(name)
    assert.equal(name,'./_environment')
    return {allowRoute:()=>true,allows:()=>({ok:external})}
  },fetch:async(url,opts)=>{
    const body=opts.body && JSON.parse(opts.body)
    calls.push({url,body,id:opts.headers['Idempotency-Key']})
    if (withdraw && url.includes('leads?select=')) return {ok:true,json:()=>calls.length===1?[{email:'qa@example.org',stop_key:'fixture'}]:[]}
    if (url.endsWith('/auth/v1/user')) return {ok:true,json:()=>({id:'tester',email_confirmed_at:'confirmed'})}
    if (url.endsWith('/mm_capture')) return {ok:!failStorage,json:()=>'00000000-0000-4000-8000-000000000001'}
    if (url.endsWith('/emails')) {
      const reply=mailResponses.shift()
      if (reply instanceof Error) throw reply
      return reply ? {ok:false,...reply} : {ok:mailOk}
    }
    return {ok:true,status:204}
  }}
  vm.runInNewContext(fs.readFileSync(require.resolve('./api/growth'),'utf8'),context)
  return async body=>{
    const token='a.'+Buffer.from(JSON.stringify({sub:'tester',aal})).toString('base64url')+'.b'
    const req={method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token,'x-vercel-forwarded-for':'192.0.2.1'},body}
    const res={code:200,setHeader(){},status(n){this.code=n;return this},json(value){this.value=value}}
    await context.module.exports(req,res)
    return {...res,calls}
  }
}
const guide={version:1,source:'guide',email:'qa@example.org'}
test('offline provider simulation distinguishes storage failure, email failure and acceptance',async()=>{
  const failed=await fakeApi({failStorage:true})(guide)
  assert.equal(failed.code,503)
  assert.equal(failed.calls.length,1)
  const unsent=await fakeApi({mailOk:false})(guide)
  assert.equal(unsent.value.sent,false)
  assert.ok(unsent.value.pass)
  assert.equal(unsent.calls.length,2)
  const sent=await fakeApi()(guide)
  assert.equal(sent.value.sent,true)
  assert.ok(sent.calls[1].body.text.includes(sent.value.pass))
  assert.doesNotMatch(sent.calls[1].body.text,/#confirm=/)
  assert.ok(sent.calls[2].body.delivered_at)
  const opted=await fakeApi()({...guide,mail:true})
  assert.match(opted.calls[1].body.text,/#confirm=/)
  const qa=await fakeApi({external:false})(guide)
  assert.equal(qa.calls.length,1)
  assert.equal(qa.value.sent,false)
})
test('both admin allowlist and second factor are required before reporting',async()=>{
  for (const opts of [{},{admin:true,aal:'aal1'}]) {
    const r=await fakeApi(opts)({action:'list'})
    assert.equal(r.code,403)
    assert.equal(r.calls.length,1)
  }
  const r=await fakeApi({admin:true})({action:'list',offset:50})
  assert.match(r.calls[1].url,/mm_lead_page$/)
  assert.equal(r.calls[1].body.page_offset,50)
})

test('muscle-gain estimates remain continuous across both former body-fat cutoffs',()=>{
  for(const [gender,boundary] of [['male',20],['female',28]]){
    const pair = [boundary-.1,boundary].map(bodyfat=>estimate({...input,gender,bodyfat,goal:'muscle'}))
    assert.ok(pair.every(r=>r.targetCals>=r.tdee))
    assert.ok(Math.abs(pair[0].targetCals-pair[1].targetCals)<5)
  }
  const rest=estimate({...input,training:0,goal:'muscle'})
  assert.equal(rest.tdee,rest.targetCals)
})
test('weight-based protein respects the energy budget for each age band',()=>{
  for (const age of [18,19,50]) {
    const r=estimate({...input,age,weight:390,bodyfat:55,training:0,goal:'recomp'})
    assert.ok(r.macros.proteinG*4 <= r.targetCals*(age===18?.30:.35))
    assert.ok(r.macros.carbG>0)
  }
})

test('calculator emails and lead records exclude estimates and goals even for legacy clients',async()=>{
  for(const extra of [{},{goal:'muscle',results:[2100,150,60,240]}]){
    const r=await fakeApi()({...guide,source:'calculator',...extra})
    assert.equal(r.value.sent,true)
    assert.equal(r.calls[0].body.requested_goal,null)
    assert.doesNotMatch(JSON.stringify(r.calls[0].body),/2100|muscle|results/)
    assert.match(r.calls[1].body.text,/calculator\.html/)
    assert.doesNotMatch(r.calls[1].body.text,/2100|kcal|protein|#confirm/i)
  }
})
test('invalid preference requests cannot fall through to lead capture',async()=>{
  for(const action of ['confirm','stop','other']){
    const r=await fakeApi()({...guide,action,key:'bad'})
    assert.equal(r.code,400)
    assert.equal(r.calls.length,0)
  }
})
test('withdrawal between selection and recheck stops follow-up',async()=>{
  const r=await fakeApi({withdraw:true})({action:'follow'})
  assert.equal(r.value.sent,false)
  assert.equal(r.calls.length,2)
  for(const call of r.calls) assert.match(call.url,/unsubscribed=is.null/)
})
test('late server responses respect newer local answers, clearing and completion',async()=>{
  for(const action of ['save','clear','finish','normal']){
    const values=new Map()
    const localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}
    let resolve
    const query={select(){return this},eq(){return this},abortSignal(){return this},maybeSingle(){return new Promise(r=>{resolve=r})}}
    const api=vm.runInNewContext(fs.readFileSync('./setup-progress.js','utf8')+'\nSetupProgress',
      {localStorage,OnboardingDraft:{...draft,clearDraft(){}},supabaseClient:{from:()=>query},AbortSignal,setTimeout(){},clearTimeout(){}})
    const user={id:'a'}
    const pending=api.restore(user)
    if(action!=='normal') api[action](user,{age:34},4)
    resolve({data:{payload:JSON.parse(draft.serializeDraft({age:31},2,Date.now()-1000))}})
    const result=await pending
    assert.equal(result?.step,action==='save'?4:action==='normal'?2:undefined)
    assert.equal(values.size,result?1:0)
  }
})
test('calculator form resets old opt-ins and transmits contact fields only',async()=>{
  let payload
  const fields=new Map([['mail','on'],['sms','on']])
  const control={}
  const form={reset:()=>fields.clear(),querySelector:()=>control}
  const dialog={querySelector:()=>form,showModal(){},close(){}}
  const api=vm.runInNewContext(fs.readFileSync('./growth.js','utf8')+'\nGrowth',{
    getSession:async()=>null,document:{getElementById:id=>id==='capture'?dialog:{style:{}}},
    window:{scrollTo(){}},AbortSignal,FormData:class {constructor(){return fields}},
    fetch:async(url,opts)=>{payload=JSON.parse(opts.body);return {ok:true,json:()=>({sent:true})}}
  })
  await api.unlock(input,estimate(input),'fullgym')
  fields.set('email',guide.email)
  fields.set('phone','')
  await form.onsubmit({preventDefault(){}})
  assert.deepEqual(payload,{...guide,source:'calculator',phone:'',mail:false,sms:false})
  assert.equal(fields.size,0)
})

test('resource mail retries a transient failure once with the identical key and body',async()=>{
  for(const failure of [{status:503},new TypeError('network')]){
    const r=await fakeApi({mailResponses:[failure,{ok:true}]})(guide)
    assert.equal(r.value.sent,true)
    assert.ok(r.calls[1].id)
    assert.deepEqual(r.calls[1],r.calls[2])
    assert.ok(r.calls[3].body.delivered_at)
  }
  const r=await fakeApi({mailResponses:[{status:502},{status:502}]})(guide)
  assert.equal(r.calls.length,3)
  assert.equal(r.value.sent,false)
  assert.ok(r.value.pass)
})
test('provider backoff, permanent failure and timeout leave the resource available without retry',async()=>{
  for(const reply of [{status:429},{status:400},{status:503,headers:{has:()=>true}},new Error('timeout')]){
    const r=await fakeApi({mailResponses:[reply]})(guide)
    assert.equal(r.calls.length,2)
    assert.equal(r.value.sent,false)
    assert.ok(r.value.pass)
  }
})
test('repeat guide requests within a minute reuse the same message unless consent changes',async()=>{
  const submit=ms=>fakeApi({clock:{now:()=>1800000000000+ms}})
  const first=await submit(1)(guide)
  const second=await submit(59000)(guide)
  assert.deepEqual(first.calls[1],second.calls[1])
  assert.notEqual(first.calls[1].id,(await submit(59000)({...guide,mail:true})).calls[1].id)
  assert.notEqual(first.calls[1].id,(await submit(60001)(guide)).calls[1].id)
})
