import {dateKey,shift,type Item} from './planner.ts'

// A Clock alarm created from a time alone rings at the next occurrence of that time.
export function alarmShortcut(i:Item,now=new Date()){
 if(i.kind!=='Alarm'||i.repeat!=='Once'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time))return
 const today=dateKey(now)
 const next=new Date(today+'T'+i.time)>now?today:shift(today,1)
 const at=new Date(i.date+'T'+i.time)
 if(i.date!==next||!(at>now)||at.getHours()!==Number(i.time.slice(0,2)))return
 return 'shortcuts://run-shortcut?name=Taskify%20Alarm&input=text&text='+encodeURIComponent(i.time)
}
