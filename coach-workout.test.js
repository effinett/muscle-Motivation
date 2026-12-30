'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {workoutRecap} = require('./api/_coach-workout');
const request = {authorization:'Bearer synthetic',workoutId:'w',revision:'v1',focusId:'e1'};
function fixture() {
  const snapshot = {revision:'v1',row:{id:'w',user_id:'member',completed:false,notes:'private',
    workout_exercises:[
      {id:'e2',order_index:2,exercise_id:'row',target_sets:3,workout_sets:[]},
      {id:'e1',order_index:1,exercise_id:'press',target_sets:2,workout_sets:[
        {id:'s1',completed:true,is_warmup:true},{id:'s2',completed:true,is_warmup:false,weight_lbs:150},
        {id:'s3',completed:false,is_warmup:false}]},
      {id:'e3',order_index:3,exercise_name:'private',target_sets:null,workout_sets:[]}
    ]}};
  const calls = [];
  const services = {
    catalog:new Map([['press','Bench Press'],['row','Cable Row']]),
    verifyBearer:async token => token==='synthetic' ? {id:'member'} : null,
    purchasesFor:async id=>[{user_id:id,product:'ai_membership',status:'active'}],
    readActive:async (...args)=>{calls.push(args);return snapshot;}
  };
  return {services,calls,snapshot,rows:snapshot.row.workout_exercises};
}
const closed = {status:'unavailable'};
test('read-only recap reports saved work in plan order and strips private fields',async()=>{
  const {services,calls,snapshot} = fixture(), before=structuredClone(snapshot);
  const result=await workoutRecap({...request,userId:'other',loggedWorkingSets:999},services);
  assert.deepEqual(calls,[['member','w']]);
  assert.deepEqual(result,{status:'ok',loggedWorkingSets:1,current:{name:'Bench Press',logged:1,target:2},
    nextPlanned:{name:'Cable Row',logged:0,target:3},openPlannedExercises:2,exercisesWithoutTarget:1});
  assert.deepEqual(snapshot,before);
});
test('unauthorized requests cannot load workout history',async()=>{
  for (const denied of [[],[{user_id:'other',product:'ai_membership',status:'active'}],
    [{user_id:'member',product:'ai_membership',status:'refunded'}]]) {
    const {services,calls}=fixture();
    services.purchasesFor=async()=>denied;
    assert.deepEqual(await workoutRecap(request,services),closed);
    assert.deepEqual(calls,[]);
  }
});
test('expired focus, stale snapshots, wrong account and malformed records yield no details',async()=>{
  for (const change of [f=>f.snapshot.revision='v0',f=>f.snapshot.row.id='different',
    f=>f.snapshot.row.user_id='other',f=>f.snapshot.row.completed=true,f=>f.rows[1].id='swapped',
    f=>f.rows[1].order_index=2,f=>f.rows[0].workout_sets=[f.rows[1].workout_sets[0]],
    f=>f.rows[1].workout_sets[1].completed='true',f=>f.rows[1].target_sets=-1,
    f=>f.services.readActive=async()=>{throw Error('private')}]) {
    const f=fixture();change(f);assert.deepEqual(await workoutRecap(request,f.services),closed);
  }
});
test('manual movements have no inferred target, name or next exercise',async()=>{
  const {services}=fixture();
  const r=await workoutRecap({...request,focusId:'e3'},services);
  assert.deepEqual(r.current,{name:null,logged:0,target:null});
  assert.equal(r.nextPlanned,null);
  assert.equal(r.openPlannedExercises,2);
});
test('no focus keeps current unknown and skips completed planned exercises',async()=>{
  const {services,rows}=fixture();
  rows[1].workout_sets[2].completed=true;
  const r=await workoutRecap({...request,focusId:null},services);
  assert.equal(r.current,null);assert.equal(r.loggedWorkingSets,2);
  assert.equal(r.nextPlanned.name,'Cable Row');
});
