import test from 'node:test'
import assert from 'node:assert/strict'
import {timeConflicts,conflictSources} from '../SC283/conflicts.js'
import {addDays,civil,inputTime} from '../SC283/model.js'
import {normalizeRule,visibleSlots,occurrence,seriesChanges,overlap} from '../SC283/recurrence.js'
import {policyChange,groupKey} from '../SC283/airing.js'
import {repeatFields} from '../SC283/repeat-form.js'

const now='2027-01-01'
const day=n=>addDays(now,n)
let serial=0
function event(date,time='20:30',end='21:30',spec){
  const e={id:'local:event'+(++serial),...civil({date,time,end}),title:'Event',cast:[],source:'personal'}
  if(spec)e.repeat=normalizeRule(e,{start:date,...spec})
  return e
}
const series=(date,spec={},time='20:30',end='21:30')=>event(date,time,end,{freq:'weekly',days:[1],...spec})
const find=(a,b,manual={})=>timeConflicts([a],Array.isArray(b)?b:[b],manual,now)
const weekly=series('2027-01-04')
test('new recurrence defaults to open, the ending on existing rules stays unchanged',()=>{
  for(const [rule,value] of [[undefined,'open'],[weekly.repeat,'open'],[{rolling:true},'rolling'],[{until:day(25)},'until'],[{count:6},'count']]){
    assert.equal(repeatFields(rule,true).split('id="seriesEnd"')[1].match(/value="(\w+)" selected/)[1],value)
  }
})
test('look beyond six dates and 90 days to every scheduled year, with unique sorted results',()=>{
  const a=series(now,{freq:'daily'}),near=event(day(230)),late=event('2110-02-05')
  const out=find(a,[late,near,weekly])
  assert.deepEqual(out.map(c=>c.other.date),['2027-01-04',near.date,late.date])
  assert.equal(find(weekly,[weekly]).length,1)
  assert.equal(find(a,[{...near,time:''},{...near,allDay:true},{...near,cancelled:true}]).length,0)
})
test('bounded, counted and monthly rolling series stop exactly at the last scheduled date',()=>{
  const stop=day(90),on=event(stop),after=event(day(91))
  for(const spec of [{until:stop},{count:91}]){
    const a=series(now,{freq:'daily',...spec})
    assert.equal(find(a,[on,after]).length,1)
    assert.equal(find(after,a).length,0)
  }
  const rolling=series(now,{freq:'daily',rolling:true})
  assert.equal(find(rolling,after).length,0)
  assert.equal(timeConflicts([rolling],[after],{},'2027-03-01').length,1)
})
test('late broadcasts, prior-night spill, adjacent endpoints and missing ends',()=>{
  const night=series('2027-01-04',{},'23:30','25:30')
  const late=series('2027-01-04',{},'25:00','26:00')
  const tue=series('2027-01-05',{days:[2]},'01:10','03:00')
  assert.equal(find(night,late)[0].day,'2027-01-04')
  assert.equal(find(tue,night)[0].day,'2027-01-04')
  assert.equal(find(late,tue)[0].other.date,'2027-01-05')
  assert.equal(find(night,event('2027-01-05','01:30','02:00')).length,0)
  assert.equal(find(event('2027-01-05','01:00',''),night).length,1)
  assert.equal(find(event('2027-01-05','01:30',''),night).length,0)
})
test('pauses, skips and a shifted one-off delay the first actual collision',()=>{
  const monday='2027-01-04',second='2027-01-11'
  const a={...weekly,exceptions:{[monday]:null}}
  const b=series(monday)
  const moved=seriesChanges(b,second,'one',{...occurrence(b,second),date:'2027-01-12'})[b.id]
  const manual=policyChange({},groupKey(a),'Break',{pauses:[['2027-01-18','2030-12-31']]})
  const hit=find(a,moved,manual)[0]
  assert.equal(hit.row.date,'2031-01-06')
  assert.equal(find(event(second),moved).length,0)
  assert.equal(find(event('2027-01-12'),moved)[0].other.occurrence,second)
  assert.equal(find(event(monday),a).length,0)
})
test('timed exceptions, hidden entries and source edits participate according to the displayed data',()=>{
  const base={...weekly,id:'show:fixture',program:'fixture',source:'radio',repeat:undefined}
  const changed={...base,time:'17:00',end:'18:00',source:'edit',fields:['time','end']}
  const list=conflictSources({[base.id]:changed},[base])
  assert.equal(find(weekly,list).length,0)
  assert.equal(find(event(base.date,'17:30',''),list).length,1)
  assert.equal(conflictSources({[base.id]:null},[base]).length,0)
  const a={...weekly,time:'',end:''}
  const special=seriesChanges(a,a.date,'one',{...occurrence(a,a.date),time:'21:00',end:'22:00'})[a.id]
  assert.equal(find(weekly,special).length,1)
})
test('leap day, 31st, year boundaries and sparse rules stay aligned',()=>{
  const leap=series('2096-02-29',{freq:'yearly'})
  assert.equal(find(leap,event('2104-02-29'))[0].row.date,'2104-02-29')
  const monthly=series('2027-01-31',{freq:'monthly'},'23:00','25:00')
  const next=series('2027-02-01',{freq:'monthly'},'00:00','00:30')
  assert.equal(find(monthly,next)[0].day,'2027-01-31')
  assert.equal(find(monthly,event('2027-03-01','00:00','00:30')).length,0)
  const a=series(now,{freq:'daily',every:97}),b=series(day(1),{freq:'daily',every:89})
  const row=find(a,b)[0]
  assert.ok(row.row.date>day(365))
  assert.equal(row.row.date,row.other.date)
  assert.equal(find(series(now,{freq:'daily',every:2}),series(day(1),{freq:'daily',every:2})).length,0)
})
test('a moved exception can overlap the following date of its own series',()=>{
  const m=seriesChanges(weekly,weekly.date,'one',{...occurrence(weekly,weekly.date),date:'2027-01-11'})[weekly.id]
  assert.equal(timeConflicts([m],[],{},now)[0].day,'2027-01-11')
  assert.equal(timeConflicts([weekly],[],{},now).length,0)
})
test('calendar intersections match independent expansion on 360 varied pairs with skips and pauses',()=>{
  const frequencies=['daily','weekly','monthly','yearly','ordinal','last']
  const make=(i,n)=>{
    const freq=frequencies[i%frequencies.length],bound=day(2200)
    const a=series(day((i*37+n*19)%219),{freq,days:[0,2,3,5],every:1+(i+n*3)%5,...(n%3?{until:bound}:{count:10+n%19})},
      i%4===0?'24:15':i%4===1?'00:10':'23:30',i%4===0?'25:15':i%4===1?'01:00':'24:40')
    const first=visibleSlots(a,{},now,bound,1,now)[0]
    if(first&&n%5===0)a.exceptions={[first.occurrence]:null}
    return a
  }
  for(let i=0;i<360;i++){
    const a=make(i,i),b=make(Math.floor(i/6)+1,i+9)
    const manual=policyChange({},groupKey(a),'Break',{pauses:[[day(270),day(385)]]})
    const expand=m=>visibleSlots(m,manual,now,day(2203),Infinity,now)
    const right=expand(b)
    let pos=0,expected
    for(const item of expand(a)){
      const from=addDays(item.date,-1),to=addDays(item.date,1)
      while(pos<right.length&&right[pos].date<from)pos++
      for(let j=pos;j<right.length&&right[j].date<=to;j++){
        if(overlap(item,right[j])){expected=[item.date,right[j].date];break}
      }
      if(expected)break
    }
    const hit=find(a,b,manual)[0]
    const actual=hit&&hit.row.date<=day(2203)&&hit.other.date<=day(2203)?[hit.row.date,hit.other.date]:undefined
    assert.deepEqual(actual,expected,JSON.stringify({i,a,b}))
  }
})

test('typing compact or full-width times gives the same values as blur and submit',()=>{
  assert.equal(inputTime('0630'),'06:30')
  assert.equal(inputTime('9：00'),'09:00')
  assert.equal(inputTime('930'),'09:30')
  assert.equal(inputTime('2515'),'25:15')
  assert.equal(inputTime('3110',true),'31:10')
  assert.equal(inputTime('3110'),'3110')
  assert.equal(inputTime(''), '')
})
test('renewal can exclude dates already in the series',()=>{
  const earlier=event('2027-01-11'),later=event('2028-01-03')
  const out=timeConflicts([weekly],[earlier,later],{},now,'2027-02-01')
  assert.deepEqual(out.map(c=>c.other.id),[later.id])
})
