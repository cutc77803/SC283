import {cast} from './cast.js'
import {lang} from './i18n.js'

const dates={
  "櫻木真乃": "04-25",
  "風野灯織": "03-04",
  "八宮めぐる": "07-22",
  "月岡恋鐘": "02-25",
  "田中摩美々": "05-24",
  "白瀬咲耶": "06-27",
  "三峰結華": "01-16",
  "幽谷霧子": "09-23",
  "小宮果穂": "07-29",
  "園田智代子": "02-24",
  "西城樹里": "11-26",
  "杜野凛世": "10-19",
  "有栖川夏葉": "08-16",
  "大崎甘奈": "12-25",
  "大崎甜花": "12-25",
  "桑山千雪": "04-18",
  "芹沢あさひ": "01-04",
  "黛冬優子": "12-04",
  "和泉愛依": "08-02",
  "浅倉透": "05-04",
  "樋口円香": "10-27",
  "福丸小糸": "11-11",
  "市川雛菜": "03-17",
  "七草にちか": "07-26",
  "緋田美琴": "09-08",
  "斑鳩ルカ": "01-31",
  "鈴木羽那": "10-02",
  "郁田はるき": "04-05",
  "関根瞳": "05-09",
  "近藤玲奈": "01-28",
  "峯田茉優": "11-28",
  "礒部花凜": "05-26",
  "菅沼千紗": "07-29",
  "八巻アンナ": "10-15",
  "希水しお": "03-28",
  "結名美月": "12-19",
  "河野ひより": "06-21",
  "白石晴香": "04-08",
  "永井真里子": "01-03",
  "丸岡和佳奈": "05-13",
  "涼本あきほ": "10-16",
  "黒木ほの香": "10-21",
  "前川涼子": "08-06",
  "芝崎典子": "09-14",
  "田中有紀": "06-26",
  "幸村恵理": "12-06",
  "北原沙弥香": "11-29",
  "和久井優": "01-24",
  "土屋李央": "08-19",
  "田嶌紗蘭": "08-25",
  "岡咲美保": "11-22",
  "紫月杏朱彩": "11-08",
  "山根綺": "02-04",
  "川口莉奈": "11-24",
  "三川華月": "02-23",
  "小澤麗那": "01-26",
  "津田健次郎": "06-11",
  "山村響": "02-10",
  "天井努": "05-31",
  "七草はづき": "02-03"
}
const roster=[...cast,{idol:'天井努',name:'津田健次郎'},{idol:'七草はづき',name:'山村響'}]
const people=roster.flatMap(p=>[p.idol.replaceAll(' ',''),p.name].map((name,i)=>({
  name,day:dates[name],id:p.id,actor:!!i
})))
export function greeting(day){
  const names=people.filter(p=>p.day===day.slice(5)).map(p=>p.name)
  if(!names.length)return ''
  const who=names.join(lang==='en'?' & ':'、')
  return lang==='ja'?who+'、誕生日おめでとう！':lang==='en'?'Happy birthday, '+who+'!':who+'，生日快乐！'
}
export function birthdays(year){
  return people.map(p=>{
    const date=year+'-'+p.day
    const label=lang==='ja'?p.name+'の誕生日':lang==='en'?p.name+'’s birthday':p.name+'的生日'
    return {id:'birthday:'+date+':'+p.name,source:'birthday',date,time:'',allDay:true,
      program:'annual_'+[...p.name].map(c=>c.codePointAt(0).toString(36)).join('_'),
      title:label,short:'🎂 '+p.name,celebrant:p.name,voice:p.actor,cast:p.id?[p.id]:[]}
  })
}
