import assert from 'node:assert/strict'
import test from 'node:test'
import {monthEnd,airDate,blocked,stopChange,policyChange,horizon} from '../SC283/airing.js'
import {finalMarker,finaleDates,programRows,programCode,guideRecords} from '../SC283/programs.js'
import {series} from '../SC283/series.js'
import {broadcast,addDays} from '../SC283/model.js'
import {calendarFile,readCalendarFile,importRows} from '../SC283/local-calendar.js'
import {normalizeRule,expand,endSchedule,finalEpisode,seriesChanges,extendSchedule,ruleAt,manualRows,occurrence} from '../SC283/recurrence.js'

const dec='2026-12-29',jan='2027-01-01',feb='2027-02-01',mar='2027-03-01'
const base={id:'local:night',title:'Night',cast:[],time:'03:00',end:'03:30',date:'2027-01-05',source:'personal'}
const start='2027-01-04'
const weekly=(extra={})=>({...base,repeat:normalizeRule(base,{start,days:[1],freq:'weekly',...extra})})
const dates=(m,date)=>expand(m,jan,'2027-05-01',Infinity,date).map(airDate)
const source=(day,extra=[],manual={},off={})=>programRows([],extra,day,manual,off)
const listed=(day,k='compass',extra=[],m={},off={})=>source(day,extra,m,off).filter(e=>e.program===k&&e.date>=jan&&!blocked(m,e))
const monday=d=>({k:'compass',time:'03:00',date:addDays(d,1),cast:['KazanoHiori'],duration:30,title:'コンパス ラジオ'})
test('month boundary includes leap years and does not depend on the length of this month',()=>{
  assert.equal(monthEnd(dec,1),'2027-01-31')
  assert.equal(monthEnd('2027-01-31',1),'2027-02-28')
  assert.equal(monthEnd('2028-01-15',1),'2028-02-29')
  assert.equal(monthEnd('2028-02-29',1),'2028-03-31')
})
test('all recurring programme rules project through the complete next Japanese broadcast month and no further',()=>{
  const shows=Object.values(series).filter(s=>s.freq&&s.freq!=='mc')
  assert.ok(shows.length>=19)
  for(const at of [jan,feb,'2027-04-01','2027-12-31','2028-01-01']){
    const until=monthEnd(at,1),first=addDays(monthEnd(at),1),all=source(at)
    for(const s of shows){
      const rows=all.filter(e=>e.program===s.k&&airDate(e)>=first)
      const expected=[]
      for(let d=first;d<=until;d=addDays(d,1)){
        const w=new Date(d).getUTCDay(),n=Math.ceil(+d.slice(8)/7)
        const start=airDate({date:s.day,time:s.time})
        const valid=s.freq==='weekdays'?w>=1&&w<=5:s.freq==='friday13'?w===5&&[1,3].includes(n):
          s.freq==='sunday'?w===0&&n<=4:(Date.parse(d)-Date.parse(start))%(s.freq*86400000)===0
        if(valid)expected.push(d)
      }
      assert.deepEqual(rows.map(airDate).sort(),expected,s.k+' '+at)
      assert.ok(rows.every(e=>e.forecast))
    }
    assert.ok(!all.some(e=>e.forecast&&!series[e.program]?.freq))
    assert.ok(!all.some(e=>e.program==='400'&&e.forecast&&e.date>=feb))
  }
})
test('late broadcasts on the last day are included and a later month opens only after rollover',()=>{
  assert.deepEqual(listed(dec).map(airDate),[start,'2027-01-11','2027-01-18','2027-01-25'])
  assert.deepEqual(listed(jan).filter(e=>airDate(e)>=feb).map(airDate),[feb,'2027-02-08','2027-02-15','2027-02-22'])
  const last=listed('2027-04-01').find(e=>e.date==='2027-06-01')
  assert.equal(airDate(last),'2027-05-31')
  assert.equal(broadcast(last).time,'27:00')
})
test('confirmed episodes replace estimates, off-air and withdrawn dates stay blank, a later date survives',()=>{
  const fresh={...monday(feb),time:'02:15',link:'https://example.org/live'}
  const cancelled={...monday('2027-02-08'),cancelled:true}
  const withdrawn={...monday('2027-02-15'),withdrawn:true}
  const rows=listed(jan,'compass',[fresh,cancelled,withdrawn]).filter(e=>airDate(e)>=feb)
  assert.equal(rows.length,2)
  const e=rows.find(e=>airDate(e)===feb)
  assert.equal(e.time,'02:15')
  assert.equal(e.forecast,false)
  assert.equal(e.link,fresh.link)
  assert.ok(rows.some(e=>airDate(e)==='2027-02-22'))
})
test('retain the final Monday at 27:00, including updates, without touching other programmes',()=>{
  const m=stopChange('compass','Radio','2027-01-11',true)
  for(const day of [jan,feb,mar]){
    const rows=listed(day,'compass',[monday('2027-01-11'),monday(feb)],m)
    assert.ok(rows.some(e=>airDate(e)==='2027-01-11'))
    assert.ok(!rows.some(e=>airDate(e)>'2027-01-11'))
    assert.ok(listed(day,'653',[],m).some(e=>airDate(e)>=feb))
  }
  assert.deepEqual(listed(jan,'compass',[],stopChange('compass','Radio','2027-01-11')).map(airDate),[start])
  assert.equal(programCode('guest3948-2200'),programCode('guest3948-2230'))
  assert.notEqual(programCode('guest1154-2000'),programCode('guest1154-2030'))
})
test('a temporary break resumes automatically and a confirmed-only policy is scoped to this show',()=>{
  const m=policyChange({},'compass','Radio',{pauses:[['2027-01-11','2027-01-24']]})
  assert.deepEqual(listed(dec,'compass',[],m).map(airDate),[start,'2027-01-25'])
  const opt=policyChange(m,'compass','Radio',{listed:true})
  assert.deepEqual(listed(feb,'compass',[monday('2027-01-11'),monday(feb)],opt).map(airDate),[feb])
  assert.equal(listed(feb,'653',[],opt).length,listed(feb,'653').length)
  const rows=manualRows(opt,source(jan),jan,mar)
  assert.ok(!Object.hasOwn(rows,'plan:compass'))
  assert.ok(Object.values(rows).every(e=>e===null))
})
test('explicit programme finale pauses estimates only, user override and later published dates can restart',()=>{
  for(const t of ['【終】番組','番組［最終回］','コンパス ラジオ 最終回'])assert.ok(finalMarker(t))
  for(const t of ['今週は休止','最終回まであと２回','コーナー最終回','最終回直前','再放送【終】','ゲストはお休み'])assert.ok(!finalMarker(t))
  const final={...monday('2027-01-18'),title:'コンパス ラジオ【最終回】'}
  const stops=finaleDates([], [final])
  assert.equal(stops.compass,'2027-01-18')
  assert.ok(!listed(jan,'compass',[final]).some(e=>airDate(e)>'2027-01-18'))
  assert.ok(!programRows([],[],mar,{}, {},stops).some(e=>e.program==='compass'&&e.forecast&&e.date>=feb))
  const user=policyChange({},'compass','Radio',{resumeAfter:stops.compass})
  assert.ok(listed(jan,'compass',[final],user).some(e=>airDate(e)===feb))
  assert.ok(listed(jan,'compass',[final,monday(feb)]).some(e=>airDate(e)==='2027-02-08'))
  assert.equal(finaleDates([], [monday(feb)],stops).compass,undefined)
  assert.equal(finaleDates([], [{...final,cancelled:true}]).compass,undefined)
  const t=Date.parse('2027-01-04T20:00:00+09:00')/1000
  const rows=guideRecords(`<tr id="onAir-123" data-start-timestamp="${t}"><td><a href="/title/653" class="title">りすLOG 【終】</a> 関根瞳</td></tr>`,start)
  assert.equal(rows[0].finale,true)
})
test('rolling personal series retains exceptions, moves the actual finish day and never repeats a split head',()=>{
  const m={...weekly({rolling:true}),exceptions:{'2027-01-11':null}}
  assert.deepEqual(dates(m,dec),[start,'2027-01-18','2027-01-25'])
  assert.equal(dates(m,jan).at(-1),'2027-02-22')
  assert.equal(dates(m,feb).at(-1),'2027-03-29')
  assert.equal(dates(m,feb).includes('2027-01-11'),false)
  const stopped=finalEpisode(m,'2027-01-18')
  assert.deepEqual(dates(stopped,mar),[start,'2027-01-18'])
  const key='2027-01-18'
  const patch=seriesChanges(m,key,'future',{...base,date:addDays(key,1),repeat:ruleAt(m,key)},'local:next')
  assert.deepEqual(dates(patch[m.id],mar),[start])
  assert.equal(dates(patch['local:next'],mar).at(-1),'2027-04-26')
  assert.ok(!patch[m.id].repeat.rolling)
})
test('explicit count and date stay fixed until manually extended or upgraded to rolling',()=>{
  for(const opts of [{count:4},{until:'2027-01-31'}]){
    const m=weekly(opts)
    assert.equal(dates(m,mar).length,4)
    assert.equal(dates({...m,repeat:extendSchedule(m.repeat,false)},mar).length,8)
    const auto={...m,repeat:extendSchedule(m.repeat,true)}
    assert.equal(dates(auto,dec).length,4)
    assert.equal(dates(auto,jan).length,8)
    assert.equal(horizon(auto.repeat,jan),'2027-02-28')
  }
  const future=weekly({until:'2027-04-30'})
  assert.equal(horizon(extendSchedule(future.repeat,true),jan),'2027-04-30')
  assert.throws(()=>weekly({rolling:true,count:4}))
  assert.throws(()=>weekly({rolling:true,through:'oops'}))
})
test('local backup round-trips the projection limit, pauses, stop day and guest edits',()=>{
  const m=weekly({rolling:true})
  const ex=seriesChanges(m,start,'one',{...occurrence(m,start),guests:['Guest']})
  const manual={...ex,...stopChange('compass','Radio','2027-02-15',true),...policyChange({},'653','Radio B',{pauses:[[start,'2027-01-30']],listed:true})}
  const file=calendarFile(manual)
  const rows=importRows(readCalendarFile(JSON.parse(JSON.stringify(file))),{})
  assert.equal(rows['event:local:night'].repeat.rolling,true)
  assert.deepEqual(occurrence(rows['event:local:night'],start).guests,['Guest'])
  assert.equal(rows['event:cut:compass'].air,true)
  assert.deepEqual(rows['event:plan:653'].pauses,[[start,'2027-01-30']])
  assert.equal(rows['event:plan:653'].listed,true)
  const bad=structuredClone(file)
  bad.edits.find(e=>e.policy).policy.pauses=[[feb,jan]]
  assert.throws(()=>readCalendarFile(bad))
})

test('finale before a pre-planned time change also removes all later segments, including after import',()=>{
  const m=weekly({rolling:true})
  const split=seriesChanges(m,feb,'future',{...base,date:addDays(feb,1),time:'03:10',repeat:ruleAt(m,feb)},'local:second')
  const next=seriesChanges(split['local:second'],mar,'future',{...base,date:addDays(mar,1),time:'03:20',repeat:ruleAt(split['local:second'],mar)},'local:third')
  const data={...split,...next,'local:other':{...m,id:'local:other'}}
  const restored=Object.fromEntries(readCalendarFile(calendarFile(data)).map(e=>[e.id,e]))
  const ended=endSchedule(restored,restored[m.id],'2027-01-11','last')
  assert.deepEqual(Object.keys(ended).sort(),[m.id,'local:second','local:third'].sort())
  assert.equal(ended['local:second'],undefined)
  assert.equal(ended['local:third'],undefined)
  assert.deepEqual(dates(ended[m.id],mar),[start,'2027-01-11'])
  assert.deepEqual(Object.keys(endSchedule(restored,restored[m.id],start,'one')),[m.id])
  assert.deepEqual(Object.keys(endSchedule(restored,restored['local:second'],feb,'all')).sort(),Object.keys(ended).sort())
  assert.ok(!Object.hasOwn(ended,'local:other'))
})
