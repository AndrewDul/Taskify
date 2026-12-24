import * as z from 'zod/mini'
import {interfaceCodes} from '../shared/control.ts'
import {answers,fieldNames,operations} from './intents.mjs'

// The fifteen tools of the experimental format. Each call is checked against its
// schema and then becomes the actions of the present decoder, so permissions,
// scope, draft, approval and proof stay in one place.
const text=(max=160)=>z.string().check(z.minLength(1),z.maxLength(max)),day=z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),clock=z.string().check(z.regex(/^([01]\d|2[0-3]):[0-5]\d$/))
const whole=(a,b)=>z.int().check(z.gte(a),z.lte(b)),pounds=z.number().check(z.gte(0),z.lte(1e6)),yes=z.literal(true),o=z.optional,list=(item,max)=>z.array(item).check(z.minLength(1),z.maxLength(max))
const repeat=z.enum(['Once','Daily','Weekdays','Weekly','Monthly']),priority=z.enum(['High','Medium','Low']),entryKinds=['Task','Event','Study','Shopping','Expense','Goal','Habit','Medication','Alarm','Bill']
const viewNames='Today Calendar Tasks Study Shopping Goals Finance Routines Insights Health Work Settings Reminders Search Memory Privacy Workspace Focus Budget Account Install CheckIn Chat'
const fail=message=>{throw Error(message)}
const need=(ok,message)=>{if(!ok)fail(message)}
const given=values=>Object.fromEntries(Object.entries(values).filter(([,v])=>v!==undefined))
// Trailing values that were not given are left out, like in the present format.
const row=(...values)=>{while(values.length&&values.at(-1)===undefined)values.pop();return values.map(v=>v===undefined?null:v)}

const define={
 note_wishes:{
  about:'Call first, once. Your reply and every wish of the user.',
  schema:{intents:list(z.strictObject({words:text(),op:z.enum([...Object.keys(operations),...answers]),target:o(text(40)),fields:o(list(z.enum(fieldNames),12)),many:o(z.boolean()),never:o(z.boolean())}),30),reply:o(z.string().check(z.maxLength(5000))),draft:o(z.enum(['discard','discard_private','separate']))},
  hints:{'intents.words':"The user's own words",'intents.op':'The operation, or talk, ask, no','intents.target':'The view, theme or language they named','intents.fields':'Details they gave besides day and hour','intents.many':'The wish needs several entries','intents.never':'They do not want this operation',reply:'What the user reads',draft:'What to do with the open draft first'},
  actions:v=>v.draft==='discard'?[['cancel']]:v.draft==='discard_private'?[['cancel','private']]:v.draft==='separate'?[['keep']]:[]
 },
 read_data:{
  about:'Ask for saved data. Totals of a month, goals, titles of up to seven days, one entry, saved facts, names of projects or groups, or the draft.',
  schema:{topic:z.enum(['finance','goals','schedule','entry','notes','projects','groups','draft']),words:o(text()),from:o(day),to:o(day)},hints:{words:'Title or key words of the user',from:'First day, or a day of the month'},
  actions:v=>[row('read',v.topic,['finance','schedule'].includes(v.topic)?v.from:v.words,v.topic==='schedule'?v.to:undefined)]
 },
 open_view:{
  about:'Open one view, an empty form, a search, or act on the open form. Runs at once.',
  schema:{view:o(text(42)),date:o(day),scale:o(z.enum(['Day','Week','Month'])),group:o(text(42)),tasks:o(z.enum(['Open','Done','All'])),search:o(text()),form:o(z.enum(entryKinds)),screen:o(yes)},
  hints:{view:viewNames+', or an existing group',date:'Calendar, or a month of Finance',group:'Filter of the calendar',tasks:'List of the Tasks view',form:'Only when the user asks for a form',screen:'Only for explicit clicks and fields of an open form'},
  actions(v){
   need([v.view,v.search,v.form,v.screen].filter(x=>x!==undefined).length===1,'Give exactly one of view, search, form or screen')
   if(v.search)return [['search',v.search]]
   if(v.form)return [['form',v.form]]
   if(v.screen)return [['screen']]
   const name=viewNames.split(' ').find(x=>x.toLowerCase()===v.view.toLowerCase())||v.view
   need(name==='Calendar'||!v.scale&&!v.group,'scale and group belong to the Calendar')
   need(name==='Tasks'||!v.tasks,'tasks belongs to the Tasks view')
   return [name==='Calendar'?row('open',name,v.date,v.scale||(v.group?'Day':undefined),v.group):name==='Tasks'?row('open',name,v.tasks):name==='Finance'?row('open',name,v.date):['open',name]]
  }
 },
 change_interface:{
  about:'Theme, language, side menu, focus timer, undo, or a gift for Tasky. Runs at once.',
  schema:{theme:o(z.enum(['light','dark'])),language:o(z.enum(interfaceCodes)),menu:o(z.enum(['open','close'])),timer:o(z.enum(['start','pause','reset'])),minutes:o(whole(1,180)),undo:o(yes),play:o(z.enum(['heart','sweet','flower','balloon','kiss','tour']))},hints:{minutes:'Length of the timer',undo:'Offers to undo the last saved change'},
  actions(v){
   const calls=[v.theme&&['theme',v.theme],v.language&&['language',v.language],v.menu&&['menu',v.menu],v.timer&&row('timer',v.timer,v.minutes),v.undo&&['undo'],v.play&&['play',v.play]].filter(Boolean)
   need(calls.length>0,'Nothing to change');need(!v.minutes||v.timer,'minutes belongs to the timer')
   return calls
  }
 },
 show_list:{
  about:'The application shows a full list, or the entry with that name, or the money left after a purchase.',
  schema:{list:o(z.enum(['day','week','bills','expenses','spending','goals','shopping','reminders','memory'])),date:o(day),name:o(text()),purchase_gbp:o(pounds)},
  actions(v){need(!!v.list!==(v.purchase_gbp!==undefined),'Give either list or purchase_gbp');return [v.list?row('list',v.list,v.date,v.name):['afford',v.purchase_gbp]]}
 },
 create_entry:{
  about:'Draft one new entry, a reminder that rings, or a workload split into sessions before a last day.',
  schema:{kind:z.enum([...entryKinds,'Reminder']),title:o(text()),date:o(day),time:o(clock),after_previous:o(yes),minutes:o(whole(1,1440)),group:o(text(42)),amount_gbp:o(pounds),repeat:o(repeat),until:o(day),priority:o(priority),alert:o(z.boolean()),notes:o(text(1200)),
   sessions:o(z.strictObject({total_minutes:whole(5,6000),session_minutes:whole(5,480),last_day:day,from:o(day),start:o(clock),end:o(clock),per_day:o(whole(1,8)),weekdays:o(list(whole(1,7),7)),after:o(text())}))},
  hints:{after_previous:'Starts at the end of the entry before it',amount_gbp:'Expense, bill, purchase or target of a goal',until:'Last day of a repeating entry',sessions:'Study or Task only',"sessions.weekdays":'1 is Monday'},
  actions(v){
   if(v.sessions){
    need(['Study','Task'].includes(v.kind)&&v.title,'Sessions need a title and the kind Study or Task')
    need(!v.time&&!v.date&&!v.minutes&&!v.repeat&&v.amount_gbp===undefined,'Give the hours and days inside sessions')
    const s=v.sessions
    return [['sessions',v.title,s.total_minutes,s.session_minutes,s.last_day,given({from:s.from,start:s.start,end:s.end,kind:v.kind,group:v.group,perDay:s.per_day,days:s.weekdays,after:s.after})]]
   }
   need(v.title||['Alarm','Medication'].includes(v.kind),'title is missing')
   need(!v.time||!v.after_previous,'Give time or after_previous')
   need(!v.alert||v.time||v.after_previous||v.kind==='Goal','An alert needs an exact time')
   const simple=v.kind==='Reminder'&&!v.minutes&&!v.group&&!v.repeat&&!v.priority,kind=v.kind==='Reminder'?'Task':v.kind,time=v.after_previous?'after':v.time
   if(v.kind==='Reminder')need(v.time||!v.repeat&&!v.date,'A reminder needs an exact time')
   const first=simple?row('remind',v.title,v.date,v.time):row(kind,v.title,v.date,time,v.minutes,v.group,v.amount_gbp,v.repeat,v.priority,v.kind==='Reminder'?true:v.alert),extra=given({until:v.until,notes:v.notes})
   return Object.keys(extra).length?[first,['edit',v.title,extra]]:[first]
  }
 },
 change_entry:{
  about:'Draft a change of one saved or drafted entry: a new day or hour, other fields, done or open again, or the task it has to wait for.',
  schema:{title:text(),saved_date:o(day),new_title:o(text()),date:o(day),time:o(z.union([clock,z.literal('')])),minutes:o(whole(1,1440)),group:o(text(42)),amount_gbp:o(pounds),repeat:o(repeat),until:o(z.union([day,z.literal('')])),priority:o(priority),alert:o(z.boolean()),notes:o(z.string().check(z.maxLength(1200))),done:o(z.boolean()),after:o(z.string().check(z.maxLength(160)))},
  hints:{title:'"#1" for a draft entry',saved_date:'Only for titles that repeat, or the day of a repeating entry',time:'Empty removes the hour',done:'false opens it again',after:'Earlier task. Empty removes the dependency'},
  actions(v){
   const fields=given({title:v.new_title,date:v.date,time:v.time,minutes:v.minutes,group:v.group,GBP:v.amount_gbp,repeat:v.repeat,priority:v.priority,alert:v.alert,until:v.until,notes:v.notes}),keys=Object.keys(fields),calls=[]
   if(v.done!==undefined)calls.push(row(v.done?'done':'reopen',v.title,v.saved_date))
   if(keys.length)calls.push(keys.every(k=>['date','time'].includes(k))?row('move',v.title,v.date,v.time,v.saved_date):row('edit',v.title,fields,v.saved_date))
   if(v.after!==undefined)calls.push(row('order',v.title,v.after||undefined))
   need(calls.length>0,'Nothing to change')
   return calls
  }
 },
 remove_entry:{about:'Draft the removal of exactly one entry.',schema:{title:text(),saved_date:o(day)},hints:{saved_date:'Only for titles that repeat'},actions:v=>[row('remove',v.title,v.saved_date)]},
 change_day:{
  about:'Move all flexible entries of a day together, or spread a blocked day over the next days. Never for one entry.',
  schema:{date:day,minutes:o(whole(-1440,1440)),to:o(day),except:o(list(text(),30)),only:o(list(z.enum(['Task','Study','Event']),3)),start:o(clock),spread_days:o(whole(2,7))},hints:{minutes:'Later, or earlier if negative',to:'Another day',except:'Titles that stay',start:'Only from this hour',spread_days:'Spread over so many days'},
  actions(v){
   if(v.spread_days){need(v.minutes===undefined&&!v.to&&!v.except&&!v.only&&!v.start,'spread_days stands alone');return [['replan',v.date,v.spread_days]]}
   need(v.minutes||v.to,'Give minutes, to or spread_days')
   const options=given({to:v.to,only:v.only,except:v.except,start:v.start})
   return [Object.keys(options).length?['shift',v.date,v.minutes||0,options]:['shift',v.date,v.minutes]]
  }
 },
 remove_day:{about:'Draft the removal of all open one-off entries of a day. Only if the user means the whole day.',schema:{date:day},actions:v=>[['removeDay',v.date]]},
 change_money:{about:'Draft one amount of the monthly budget.',schema:{field:z.enum(['income','reserve','fixed_costs','predicted_spending']),amount_gbp:pounds,month:o(day)},hints:{month:'Any day of another month'},actions:v=>[row({income:'budget',reserve:'reserve',fixed_costs:'costs',predicted_spending:'estimate'}[v.field],v.amount_gbp,v.month)]},
 save_for_goal:{about:'Draft a payment into a savings goal or out of it.',schema:{goal:text(),amount_gbp:pounds,direction:z.enum(['in','out'])},actions(v){need(v.amount_gbp>0,'amount_gbp must be positive');return [[v.direction==='in'?'deposit':'withdraw',v.goal,v.amount_gbp]]}},
 change_bill:{
  about:'Draft a change of one payment of a repeating bill, or of all from that date. A paid bill is change_entry with done.',
  schema:{title:text(),date:day,scope:z.enum(['once','future']),amount_gbp:o(pounds),new_date:o(day),remove:o(yes)},hints:{date:'Due date of the payment'},
  actions(v){need(v.remove?v.amount_gbp===undefined&&!v.new_date:v.amount_gbp!==undefined||v.new_date,'Give amount_gbp, new_date or remove');return [['editBill',v.title,v.date,v.scope,given({GBP:v.amount_gbp,date:v.new_date,remove:v.remove})]]}
 },
 change_note:{about:'Draft a new saved fact, a corrected one, or forget one.',schema:{new_fact:o(text(240)),old_note:o(text(300))},hints:{old_note:'The exact saved note to replace or forget'},actions(v){need(v.new_fact||v.old_note,'Give new_fact or old_note');return [v.new_fact&&v.old_note?['replace',v.old_note,v.new_fact]:v.new_fact?['remember',v.new_fact]:['forget',v.old_note]]}},
 organise:{
  about:'Draft a change of groups, areas of the menu, projects or planner settings.',
  schema:{action:z.enum(['add_group','rename_group','move_group','remove_group','group_type','add_area','remove_area','rename_area','place_area','show_section','hide_section','add_project','project_deadline','setting']),name:text(120),new_name:o(text(42)),area:o(text(42)),kind:o(z.enum(['Task','Event','Study','Shopping','Habit','Expense','Goal','Trip'])),position:o(whole(1,30)),due:o(day),entries:o(list(text(),15)),value:o(z.union([z.boolean(),whole(0,180)]))},
  hints:{name:'Group, area, section, project, or the setting travel, rest, patterns or suggestions',kind:'Type of a group, or Goal or Trip for a project',entries:'Titles that belong to the project',value:'Minutes, or true and false'},
  actions(v){
   const want=(key,message=key+' is missing')=>{need(v[key]!==undefined,message);return v[key]}
   switch(v.action){
    case 'add_group':return [row('group',v.name,v.area)]
    case 'rename_group':return [['rename',v.name,want('new_name')]]
    case 'move_group':return [['moveGroup',v.name,want('area')]]
    case 'remove_group':return [['removeGroup',v.name]]
    case 'group_type':return [['groupType',v.name,want('kind')]]
    case 'add_area':return [['area','add',v.name]]
    case 'remove_area':return [['area','remove',v.name]]
    case 'rename_area':return [['area','rename',v.name,want('new_name')]]
    case 'place_area':return [['area','position',v.name,want('position')]]
    case 'show_section':return [['section',v.name,'show']]
    case 'hide_section':return [['section',v.name,'hide']]
    case 'add_project':return [row('project',v.name,want('due'),v.kind||'Goal',v.entries)]
    case 'project_deadline':return [['deadline',v.name,want('due')]]
    default:need(['travel','rest'].includes(v.name)?typeof v.value==='number':['patterns','suggestions'].includes(v.name)&&typeof v.value==='boolean','A setting is travel or rest in minutes, patterns or suggestions as true or false');return [['setting',v.name,v.value]]
   }
  }
 }
}
const schemas=Object.fromEntries(Object.entries(define).map(([name,d])=>[name,z.strictObject(d.schema)]))
// The provider gets names, types, allowed values and short descriptions. Lengths,
// patterns and limits are checked here and would only cost tokens there.
const local=['$schema','minLength','maxLength','minItems','maxItems','pattern','minimum','maximum','additionalProperties']
function slim(node,hints,path=''){
 if(Array.isArray(node))return node.map(x=>slim(x,hints,path))
 if(!node||typeof node!=='object')return node
 const out={}
 for(const [k,v] of Object.entries(node)){
  if(local.includes(k))continue
  if(k==='properties')out.properties=Object.fromEntries(Object.entries(v).map(([key,value])=>{const at=path?path+'.'+key:key;return [key,{...slim(value,hints,at),...hints[at]?{description:hints[at]}:{}}]}))
  else out[k]=slim(v,hints,path)
 }
 return out
}
export const toolNames=Object.keys(define)
export const toolList=Object.entries(define).map(([name,d])=>({type:'function',function:{name,description:d.about,parameters:slim(z.toJSONSchema(schemas[name]),d.hints||{})}}))
export class ToolFault extends Error{}
// One call as the actions of the decoder. Anything outside the schema is a fault.
export function toActions(name,args){
 if(!Object.hasOwn(define,name))throw new ToolFault('There is no tool '+String(name).slice(0,40))
 if(!args||typeof args!=='object'||Array.isArray(args))throw new ToolFault(name+' needs named arguments')
 // An absent value is sometimes written as null. It never fills a required one.
 const clean=Object.fromEntries(Object.entries(args).filter(([,v])=>v!==null)),checked=schemas[name].safeParse(clean)
 if(!checked.success){const issue=checked.error.issues[0];throw new ToolFault(name+': '+[issue.path.join('.'),issue.message].filter(Boolean).join(' '))}
 try{return {values:checked.data,actions:define[name].actions(checked.data)}}catch(error){throw new ToolFault(name+': '+error.message)}
}
