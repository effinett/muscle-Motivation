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
