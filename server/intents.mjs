// One contract for what the person wants, shared by every answer format. A list
// row of the present format and the arguments of a native tool become the same
// intent, so the checks behind it do not depend on how the model answered.
//
//   words   the person's own words for this wish
//   op      the operation, one name of the table below
//   target  the view, theme, language, menu state or timer step that was named
//   fields  details that the person gave, each has to be set by the action
//   many    the wish asks for several entries, such as a plan of a day
//   never   the operation must not happen
//
// "can" lists the actions that may serve a wish. They never reach further than
// the wish: one entry never stands for a day, a group or a note.
const planned=['Task','Event','Study'],create=[...planned,'Habit','Shopping','Goal','Expense','Bill','Alarm','Medication','remind']
const entry={effect:'create',can:[...create,'sessions']},one=(...can)=>({effect:'change',can}),amount={effect:'money',can:['budget','reserve','costs','estimate']},view=(...can)=>({effect:'view',can})
export const operations={
 ...Object.fromEntries(create.map(op=>[op,entry])),remind:{effect:'create',can:[...create,'edit','move']},sessions:{effect:'create',can:['sessions','Study','Task']},
 move:one('move','edit','remind'),edit:one('edit','move','remind',...create),done:one('done'),reopen:one('reopen'),order:one('order','edit'),
 deposit:{effect:'money',can:['deposit']},withdraw:{effect:'money',can:['withdraw']},budget:amount,reserve:amount,costs:amount,estimate:amount,editBill:{effect:'money',can:['editBill']},
 shift:{effect:'bulk',can:['shift','move','edit']},replan:{effect:'bulk',can:['replan','move','edit']},
 remove:{effect:'erase',can:['remove']},forget:{effect:'erase',can:['forget']},removeDay:{effect:'erase-many',can:['removeDay','remove']},removeGroup:{effect:'erase-many',can:['removeGroup']},
 remember:one('remember','replace'),replace:one('replace'),
 group:one('group'),rename:one('rename'),moveGroup:one('moveGroup'),groupType:one('groupType'),area:one('area'),section:one('section'),setting:one('setting'),project:one('project'),deadline:one('deadline'),
 open:view('open','list'),list:view('list','open'),form:view('form'),theme:view('theme'),language:view('language'),menu:view('menu'),timer:view('timer'),search:view('search','open'),undo:view('undo'),play:view('play'),afford:view('afford'),screen:view('screen')
}
export const answers=['ask','no','talk']
export const fieldNames=['title','date','time','minutes','group','GBP','repeat','priority','alert','after','until','notes']
export const effectOf=op=>operations[op]?.effect
const name=text=>[...answers,...Object.keys(operations)].find(x=>x.toLowerCase()===String(text).trim().toLowerCase())
const intent=({words,op,target,fields=[],many=false,never=false})=>({quote:String(words).trim().slice(0,160),by:name(op)||String(op||''),names:fields.filter(f=>fieldNames.includes(f)),target:target||undefined,many:!!many,never:!!never})
// ["words","open","Calendar"], ["words","Task","priority","many"], ["words","not","remove"]
export function fromRow([words,op,...rest]){
 const never=op==='not',extra=rest.filter(x=>typeof x==='string')
 if(never)op=extra.shift()||''
 return intent({words,op,never,fields:extra.filter(x=>fieldNames.includes(x)),many:extra.includes('many'),target:extra.find(x=>x!=='many'&&!fieldNames.includes(x))})
}
// The same wish as the named arguments of a native tool.
export const fromArguments=value=>intent(value)
export const intentSchema={
 type:'object',additionalProperties:false,required:['words','op'],
 properties:{
  words:{type:'string',maxLength:160,description:"The user's own words for this wish"},op:{type:'string',enum:[...Object.keys(operations),...answers]},
  target:{type:'string',description:'Named view, theme, language, menu state or timer step'},fields:{type:'array',items:{type:'string',enum:fieldNames}},
  many:{type:'boolean',description:'The wish needs several entries'},never:{type:'boolean',description:'The user does not want this operation'}
 }
}

// Readings that lead to the same kind of result need no question.
const families=[planned,['move','edit'],['open','list'],['shift','replan'],['remember','replace']]
export const sameReading=(a,b)=>families.some(f=>f.includes(a)&&f.includes(b))
// How the application names a reading when the person has to choose.
const nouns={Task:['zadanie','a task'],Event:['spotkanie','an event'],Study:['naukę','a study session'],Habit:['nawyk','a habit'],Shopping:['zakupy','shopping'],Goal:['cel','a goal'],Expense:['wydatek','an expense'],Bill:['rachunek','a bill'],Alarm:['budzik','an alarm'],Medication:['prywatne przypomnienie','a private reminder'],
 remind:['przypomnienie','a reminder'],sessions:['kilka sesji','several sessions'],move:['zmianę terminu','a new time'],edit:['zmianę wpisu','a change of an entry'],done:['odhaczenie','ticking it off'],reopen:['ponowne otwarcie','opening it again'],order:['kolejność','an order'],
 deposit:['wpłatę na cel','a deposit'],withdraw:['wypłatę z celu','a withdrawal'],budget:['dochód','income'],reserve:['rezerwę','the reserve'],costs:['koszty stałe','fixed costs'],estimate:['szacowane wydatki','estimated spending'],editBill:['zmianę rachunku','a change of a bill'],
 shift:['przesunięcie całego dnia','moving a whole day'],replan:['nowe rozłożenie dnia','spreading a day'],remove:['usunięcie jednego wpisu','removing one entry'],removeDay:['usunięcie całego dnia','removing a whole day'],removeGroup:['usunięcie grupy','removing a group'],
 remember:['zapamiętanie','a new note'],replace:['poprawienie notatki','correcting a note'],forget:['usunięcie notatki','forgetting a note'],group:['nową grupę','a new group'],project:['projekt','a project'],talk:['samą rozmowę','just talking'],ask:['pytanie','a question'],no:['nic do zrobienia','nothing to do']}
export const reading=(op,pl)=>nouns[op]?.[pl?0:1]||(pl?'inną zmianę':'another change')
