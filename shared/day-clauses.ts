import {clean} from './memory.ts'
import {spokenHours} from './polish.ts'

// Separate activities using time anchors as well as punctuation. Avoid turning
// an end time, a journey length or a course number into a new appointment.
export function dayClauses(text:string){
 return spokenHours(text)
  .replace(/\b(do|od|o) (?:godzin(?:y|ie)|godz\.?) (?=\d)/giu,'$1 ')
  .replace(/(\S)(?<!\b(?:o|od|do))\s+(?=(?:o |od )?\d{1,2}(?::\d\d)? (?:mam |zaczynam |na uczelni|w pracy|w szkole|wyk[lł]ad|zaj[eę]cia|spotkanie|trening|pobudka)\b)/giu,'$1, ')
  .replace(/(\S)\s+(?=(?:jad[eę] (?:na|do) |dojazd (?:na|do|zajmuje|trwa) |do \d{1,2}(?::\d\d)? mam ))/giu,'$1, ')
  .replace(/((?:powr[oó]t|wracam|wr[oó]ci[cć]|wr[oó]c[eę]) do domu)\s+(?=(?:zje[sś][cć] |jem |obiad|kolacj|[sś]niadanie))/giu,'$1, ')
  .split(/\s*[,;]\s*|\s+(?:(?:a |i )?(?:p[oó][zź]niej|potem|nast[eę]pnie|znowu|na koniec)|oraz|i (?=nauk|sesj|praca|spotkanie|spa[cć](?= |$)|id[eę] spa|i[sś][cć] spa))\s*/iu)
  .map(x=>x.replace(/^(?:i |a |potem |p[oó][zź]niej |nast[eę]pnie |chc[eę] |musz[eę] )+/iu,'').trim())
  .filter(Boolean)
}

export function commute(part:string){
 const match=clean(part).match(/^(?:jade|dojezdzam|dojazd|podroz|droga)(?: (na uczelnie|do pracy|do szkoly|do biura|na zajecia))?(?: (?:trwa|zajmuje)(?: mi)?)?(?: z| okolo| jakies)? (\d{1,3}) (?:min|minut\w*)\.?$/)
 if(!match)return
 const labels:Record<string,string>={'na uczelnie':'na uczelnię','na zajecia':'na zajęcia','do szkoly':'do szkoły'}
 return {title:match[1]?'Dojazd '+(labels[match[1]]||match[1]):'Dojazd',duration:Number(match[2])}
}

export function activityName(title:string){
 const name=title.trim()
  .replace(/\banuki\b/gi,'nauki')
  .replace(/^(?:mam |zaczynam )/iu,'')
  .replace(/\s+(?:czyli |wi[eę]c )?(?:musz[eę] |chc[eę] )?(?:wcze[sś]niej )?wyjecha[cć](?: wcze[sś]niej)?(?: z domu)?$/iu,'')
  .replace(/\s+tak$/iu,'')
  .replace(/^(?:po)?uczy[cć] si[eę](?= |$)/iu,'Nauka')
  .replace(/^zje[sś][cć] (obiad|kolacj[eę]|[sś]niadanie)$/iu,'$1')
 const names:Record<string,string>={
  'na uczelni':'Zajęcia na uczelni',uczelnia:'Zajęcia na uczelni',zajecia:'Zajęcia',wyklady:'Wykłady',
  'powrot do domu':'Powrót do domu','wrocic do domu':'Powrót do domu','wracam do domu':'Powrót do domu','wroce do domu':'Powrót do domu',
  'isc spac':'Koniec dnia','ide spac':'Koniec dnia',spac:'Koniec dnia',kolacje:'Kolacja'
 }
 const key=clean(name)
 return Object.hasOwn(names,key)?names[key]:name
}
