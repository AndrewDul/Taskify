import React,{useState} from 'react'
import {ArrowRight,Check,ChevronDown,ChevronUp,Clock3,Flag,ListChecks,Moon,Play,Sun,Timer,X} from 'lucide-react'
import {overview,pace,suggestTask,type Pulse} from '../shared/day'
import {billsDueSoon} from '../shared/bills'
import {layoutOf} from '../shared/workspace'
import {type Plan,type Item,formatDay,dateKey} from '../shared/planner'
import type {Language} from '../shared/languages'

type Focus=(minutes:number,item?:Item)=>void
export function Briefing({p,run,focus,pulse,check,pl}:{p:Plan,run:(text:string)=>void,focus:Focus,pulse?:Pulse,check:()=>void,pl:boolean}){
 const [folded,set]=useState(localStorage.briefHidden==='yes')
 const now=new Date(),day=dateKey(now),minute=now.getHours()*60+now.getMinutes()
 const bills=React.useMemo(()=>layoutOf(p).sections.includes('Finance')?billsDueSoon(p,day).length:0,[p,day])
 const {all,left,deadlines,free,evening,next}=React.useMemo(()=>overview(p),[p,day,minute])
 const suggested=React.useMemo(()=>suggestTask(p,new Date(),pulse),[p,pulse,day,minute])
 const t=(a:string,b:string)=>pl?a:b
 return <div className="briefing">
  <button type="button" className="briefToggle" aria-expanded={!folded} onClick={()=>{localStorage.briefHidden=folded?'no':'yes';set(!folded)}}>
   {evening?<Moon/>:<Sun/>}{evening?t('Podsumowanie dnia','Evening review'):t('Plan na dziś','Daily briefing')}{folded?<ChevronDown/>:<ChevronUp/>}
  </button>
  {!folded&&<>
   <div className="briefNumbers">
    <div><ListChecks/><b>{evening?all.length-left.length+' / '+all.length:left.length}</b><small>{evening?t('Gotowe','Completed'):t('Pozostało','Left today')}</small></div>
    <div><Flag/><b>{deadlines.length}</b><small>{t('Terminy · 7 dni','Due in 7 days')}</small></div>
    <div><Clock3/><b>{Math.floor(free/60)}h {free%60}m</b><small>{t('Wolne do 21:00','Free until 9 pm')}</small></div>
   </div>
   {next&&<small className="nextLine">{next.time} · {next.private||next.kind==='Medication'?t('Prywatne przypomnienie','Private reminder'):next.title}</small>}
   {deadlines.length>0&&<small className="nextLine">{deadlines[0].title} · {formatDay(deadlines[0].due)}</small>}
   {bills>0&&<button className="link billPrompt" onClick={()=>run(t('Pokaż rachunki na 7 dni','Show bills for the next seven days'))}>
    {t('Rachunki na najbliższe 7 dni','Bills due in the next 7 days')} · {bills}<ArrowRight/>
   </button>}
   <div className="briefActions">
    <button className="soft" onClick={()=>run(evening?t('Podsumuj dzień','Evening review'):t('Zaplanuj dzień','Plan my day'))}>{evening?t('Podsumuj','Review day'):t('Ułóż plan','Plan my day')}<ArrowRight/></button>
    <button className="soft" onClick={()=>focus(suggested.minutes||pace(pulse),suggested.minutes?suggested.item:undefined)}><Timer/>{t('Skupienie','Focus')}</button>
    <button className="soft" onClick={check}>{t('Samopoczucie','Check in')}</button>
   </div>
  </>}
 </div>
}
const labels:Record<string,string[]>={
 en:['How are you feeling?','Energy','Mood','Motivation','Hours slept','Use for this session','Skip'],
 pl:['Jak się czujesz?','Energia','Samopoczucie','Motywacja','Godziny snu','Użyj w tej sesji','Pomiń'],
 es:['¿Cómo te sientes?','Energía','Ánimo','Motivación','Horas de sueño','Usar en esta sesión','Omitir'],
 fr:['Comment ça va ?','Énergie','Humeur','Motivation','Heures de sommeil','Utiliser pour cette session','Passer'],
 ro:['Cum te simți?','Energie','Stare','Motivație','Ore de somn','Folosește în această sesiune','Omite'],
 hi:['कैसा लग रहा है?','ऊर्जा','मनोदशा','प्रेरणा','नींद के घंटे','इस सत्र में उपयोग करें','छोड़ें'],
 ur:['آپ کیسا محسوس کر رہے ہیں؟','توانائی','مزاج','حوصلہ','نیند کے گھنٹے','اس سیشن میں استعمال کریں','چھوڑ دیں'],
 pa:['ਤੁਸੀਂ ਕਿਵੇਂ ਮਹਿਸੂਸ ਕਰਦੇ ਹੋ?','ਊਰਜਾ','ਮਨੋਦਸ਼ਾ','ਪ੍ਰੇਰਣਾ','ਨੀਂਦ ਦੇ ਘੰਟੇ','ਇਸ ਸੈਸ਼ਨ ਲਈ ਵਰਤੋ','ਛੱਡੋ'],
 ar:['كيف تشعر؟','الطاقة','المزاج','الحافز','ساعات النوم','استخدم لهذه الجلسة','تخطّ'],
 zh:['你感觉怎么样？','精力','心情','动力','睡眠时间','仅本次使用','跳过'],
 pt:['Como se sente?','Energia','Humor','Motivação','Horas de sono','Usar nesta sessão','Saltar'],
 de:['Wie geht es dir?','Energie','Stimmung','Motivation','Schlafstunden','Für diese Sitzung nutzen','Überspringen'],
 uk:['Як ти почуваєшся?','Енергія','Настрій','Мотивація','Години сну','Лише на цей сеанс','Пропустити'],
 cy:['Sut wyt ti?','Egni','Hwyliau','Cymhelliant','Oriau o gwsg','Defnyddio am y sesiwn hon','Hepgor'],
 it:['Come ti senti?','Energia','Umore','Motivazione','Ore di sonno','Usa in questa sessione','Salta'],
 bn:['কেমন লাগছে?','শক্তি','মেজাজ','প্রেরণা','ঘুমের সময় (ঘণ্টা)','এই সেশনে ব্যবহার করুন','এড়িয়ে যান'],
 gu:['કેવું લાગે છે?','ઊર્જા','મનોદશા','પ્રેરણા','ઊંઘના કલાકો','આ સત્રમાં વાપરો','છોડી દો'],
 'zh-TW':['你感覺怎麼樣？','精力','心情','動力','睡眠時數','僅限本次使用','略過'],
 vi:['Bạn cảm thấy thế nào?','Năng lượng','Tâm trạng','Động lực','Số giờ ngủ','Dùng cho phiên này','Bỏ qua'],
 fil:['Kumusta ang pakiramdam mo?','Lakas','Pakiramdam','Motibasyon','Oras ng tulog','Gamitin sa sesyong ito','Laktawan'],
 ko:['기분이 어떠세요?','에너지','기분','의욕','수면 시간','이번에만 사용','건너뛰기'],
 ja:['調子はどうですか？','体力','気分','やる気','睡眠時間','今回だけ使う','スキップ'],
 tr:['Nasıl hissediyorsun?','Enerji','Ruh hâli','Motivasyon','Uyku süresi','Bu oturumda kullan','Atla'],
 fa:['چه حسی دارید؟','انرژی','حال','انگیزه','ساعت خواب','استفاده در این جلسه','رد شدن'],
 so:['Sidee ayaad dareemaysaa?','Tamar','Niyadda','Dhiirrigelin','Saacadaha hurdada','Isticmaal kulankan','Ka gudub'],
 ht:['Kijan w santi w?','Enèji','Imè','Motivasyon','Kantite èdtan dòmi','Itilize pou sesyon sa a','Sote'],
 ta:['எப்படி உணர்கிறீர்கள்?','ஆற்றல்','மனநிலை','ஊக்கம்','தூங்கிய மணிநேரம்','இந்த அமர்வில் மட்டும் பயன்படுத்து','தவிர்'],
 te:['మీకు ఎలా అనిపిస్తోంది?','శక్తి','మానసిక స్థితి','ప్రేరణ','నిద్ర గంటలు','ఈ సెషన్‌లో వాడండి','దాటవేయండి'],
 lt:['Kaip jautiesi?','Energija','Nuotaika','Motyvacija','Miego valandos','Taikyti šiam seansui','Praleisti'],
 sk:['Ako sa cítiš?','Energia','Nálada','Motivácia','Hodiny spánku','Použiť pre túto reláciu','Preskočiť'],
 hu:['Hogy érzed magad?','Energia','Hangulat','Motiváció','Alvással töltött órák','Csak most használom','Kihagyás'],
 bg:['Как се чувстваш?','Енергия','Настроение','Мотивация','Часове сън','Само за тази сесия','Пропусни'],
 ne:['कस्तो महसुस गर्दै हुनुहुन्छ?','ऊर्जा','मनोदशा','प्रेरणा','निद्राको घण्टा','यस सत्रमा प्रयोग गर्नुहोस्','छोड्नुहोस्'],
 yue:['你覺得點呀？','精力','心情','動力','瞓咗幾多個鐘','今次用','略過'],
 sq:['Si ndihesh?','Energjia','Humori','Motivimi','Orët e gjumit','Përdor për këtë seancë','Kalo'],
 yo:['Báwo ni ara rẹ?','Agbára','Ìṣesí','Ìwúrí','Wákàtí oorun','Lò fún ìgbà yìí','Fò ó'],
 am:['ምን ይሰማዎታል?','ጉልበት','ስሜት','ተነሳሽነት','የእንቅልፍ ሰዓት','ለዚህ ጊዜ ይጠቀሙ','ዝለል'],
 el:['Πώς αισθάνεσαι;','Ενέργεια','Διάθεση','Κίνητρο','Ώρες ύπνου','Χρήση για αυτή τη συνεδρία','Παράλειψη'],
 ru:['Как самочувствие?','Энергия','Настроение','Мотивация','Часы сна','На этот сеанс','Пропустить']
}
export function CheckIn({lang,initial,apply,skip}:{lang:Language,initial?:Pulse,apply:(v:Pulse)=>void,skip:()=>void}){
 const [values,set]=useState<Pulse>(initial||{energy:5,mood:5,drive:5,sleep:7})
 const l=labels[lang.code]||labels[lang.code.split('-')[0]]||labels.en
 return <div className="pulseForm" lang={lang.code} dir={/^(ar|fa|ur)-/.test(lang.code)?'rtl':'ltr'}>
  <div className="line"><h3 className="grow">{l[0]}</h3><button className="icon" aria-label={l[6]} onClick={skip}><X/></button></div>
  {(['energy','mood','drive','sleep'] as const).map((k,i)=><label key={k}>
   <span>{l[i+1]}<b>{values[k]}{k==='sleep'?values[k]===10?'+ h':' h':' / 10'}</b></span>
   <input type="range" aria-label={l[i+1]} min={0} max={10} step={k==='sleep'?.5:1} value={values[k]} onChange={e=>set({...values,[k]:+e.currentTarget.value})}/>
  </label>)}
  <small>{lang.code==='pl-PL'?'Tylko w tej karcie, bez wysyłania do AI.':'Only in this tab. These scores stay out of AI requests.'}</small>
  <div className="line wrap"><button className="white" onClick={()=>apply(values)}><Check/>{l[5]}</button><button className="link" onClick={skip}>{l[6]}</button></div>
 </div>
}
export function NextStep({p,pulse,focus,pl,reset}:{p:Plan,pulse:Pulse,focus:Focus,pl:boolean,reset:()=>void}){
 const next=suggestTask(p,new Date(),pulse)
 const limit=pace(pulse)
 return <div className="pulseForm">
  {!next.minutes&&<small>{pl?'Masz teraz zajęty termin. Wybierz start, kiedy będziesz mieć czas.':'Your calendar is busy. Start when you are ready.'}</small>}
  <small>{pl?'Proponowana sesja':'Suggested session'} · {next.minutes||limit} min</small>
  <strong>{next.minutes&&next.item?next.item.title:pl?'Własna sesja skupienia':'Personal focus session'}</strong>
  <div className="line wrap">
   <button className="white" onClick={()=>focus(next.minutes||limit,next.minutes?next.item:undefined)}><Play/>{pl?'Zacznij':'Start focus'}</button>
   <button className="link" onClick={reset}>{pl?'Usuń odpowiedzi':'Forget scores'}</button>
  </div>
 </div>
}
