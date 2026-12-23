import {clean} from '../shared/memory'
import {tr} from './i18n'

const normal=(text:string)=>clean(text).replace(/\s+/g,' ').trim()
const labels:Record<string,string>={
 tytul:'Title',nazwa:'Title',typ:'Type',data:'Date',godzina:'Time',grupa:'Group',priorytet:'Priority',notatki:'Notes',kwota:'Amount',
 zapisz:'Save','zapisz zmiany':'Save changes','zapisz budzet':'Save budget',anuluj:'Cancel',zamknij:'Close',dalej:'Next',poprzedni:'Previous',
 dzis:'Today',tydzien:'Week',dzien:'Day',miesiac:'Month',wszystkie:'All',otwarte:'Open',ukonczone:'Done',wysoki:'High',niski:'Low',
 ustawienia:'Settings',wiecej:'Show more',mniej:'Show less',codziennie:'Daily',jednorazowo:'Once',powtarzanie:'Repeat'
}
function matches(label:string,wanted:string){
 const key=normal(wanted)
 const alias=Object.hasOwn(labels,key)?labels[key]:wanted
 const target=normal(label)
 return [key,normal(alias),normal(tr(alias))].some(candidate=>candidate===target||candidate===target.replace(/\s*\(£\)$/,''))
}
type Field=HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement
function label(el:HTMLElement){
 const direct=el.getAttribute('aria-label')||el.title
 if(direct)return direct
 if(el.matches('button,summary'))return el.querySelector('strong')?.innerText||el.innerText
 const parent=(el as Field).labels?.[0]
 return parent?Array.from(parent.childNodes).filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join(' ').trim()||parent.innerText.split('\n')[0]:el.getAttribute('placeholder')||''
}
const visible=(el:HTMLElement)=>!!el.getClientRects().length&&(!el.closest('.taskyStage')||!!el.closest('.taskyMenu,.composerTools,.draftCard,.replyOptions'))&&!el.closest('[hidden],[inert],[aria-hidden=true]')&&getComputedStyle(el).visibility!=='hidden'&&!el.matches(':disabled')

// Only raw, explicit user commands can operate the current view. Never take
// selectors, scripts, credentials or approval decisions from model output.
export type ScreenIndex={entries?:{el:HTMLElement,name:string}[]}
export function screenCommand(raw:string,index:ScreenIndex,operate:(el:HTMLElement)=>void){
 const s=normal(raw)
 const click=s.match(/^(?:kliknij|nacisnij|wybierz przycisk|click|press) (?:przycisk |button )?(.+)$/)
 const field=raw.trim().match(/^(?:ustaw pole|wype[lł]nij pole|wybierz w polu|set field|fill field) (.+?)\s*(?::|=| na | to )\s*(.+)$/iu)
 const list=/^(?:pokaz przyciski|co moge kliknac|pokaz dostepne opcje|list controls|show buttons)\??$/.test(s)
 const popup=document.querySelector<HTMLElement>('.commandBoard .popup')
 const form=popup?.querySelector<HTMLFormElement>('form.fields,form.stack')
 const save=form&&/^(?:zapisz|zapisz formularz|zapisz zmiany|save|save changes|submit form)$/.test(s)
 const close=popup&&/^(?:zamknij(?: okno| formularz)?|anuluj|close(?: form| window)?|cancel)$/.test(s)
 const item=s.match(/^(edytuj|otworz wpis|edit|ukoncz|oznacz jako wykonane|complete|przywroc|reopen) (?:zadanie |wpis |task |item )?(.+)$/)
 if(!click&&!field&&!list&&!save&&!close&&!item)return
 const pl=!/^(click|press|set|fill|list|show|save|submit|cancel|close|edit|complete|reopen)\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const restricted=t('Dokończ tę czynność bezpośrednio w oknie aplikacji.','Complete this action in the app window.')
 const ambiguous=t('Podaj dokładną nazwę lub numer z „pokaż przyciski”.','Give the exact name or number from “show buttons”.')
 if(item&&!popup){
  const rows=Array.from(document.querySelectorAll<HTMLElement>('.commandBoard .row')).filter(el=>visible(el)&&normal(el.querySelector('.rowBody strong')?.textContent||'')===item[2])
  if(rows.length===1){
   const row=rows[0],edit=/^edytuj|^otworz|^edit/.test(item[1])
   const button=row.querySelector<HTMLButtonElement>(edit?'.rowBody':'.check')
   if(!button||button.disabled)return restricted
   if(!edit&&row.classList.contains('checked')!==/przywroc|reopen/.test(item[1]))return t('Ten wpis ma już taki stan.','That entry already has this status.')
   button.click()
   return t('Wybrano wpis.','Entry selected.')
  }
  if(rows.length>1)return ambiguous
  return
 }
 if(item)return
 const root=popup||document
 const controls=Array.from(root.querySelectorAll<HTMLElement>('button,summary,input,select,textarea')).filter(visible)
 if(close){popup.querySelector<HTMLButtonElement>('.popupTitle button')?.click();return t('Sprawdź okno.','Check the window.')}
 if(popup?.querySelector('input[type=password],input[type=email]')||document.querySelector('dialog[open]'))return restricted
 if(save){
  form.requestSubmit()
  return t('Sprawdzam formularz.','Checking the form.')
 }
 const available=controls.filter(el=>label(el))
 if(list)index.entries=available.map(el=>({el,name:label(el)}))
 if(list)return available.map((el,i)=>(i+1)+'. '+label(el).replace(/\s+/g,' ').slice(0,90)).join('\n')||ambiguous
 const name=field?.[1]||click![1]
 const numeric=name.match(/^#?(\d+)$/)
 const selected=numeric&&index.entries?.[Number(numeric[1])-1]
 if(numeric&&(!selected||!available.includes(selected.el)||label(selected.el)!==selected.name))return ambiguous
 const options=selected?[selected.el]:available.filter(el=>matches(label(el),name))
 if(options.length!==1)return ambiguous
 const el=options[0]
 if(el.matches('input[type=password],input[type=email],input[type=file],input[type=hidden]')||el.closest('a[download]'))return restricted
 if(click){
  if(!el.matches('button,summary,input[type=checkbox],input[type=radio]'))return t('Użyj „ustaw pole nazwa: wartość”.','Use “set field name: value”.')
  const name=label(el)
  operate(el)
  return t('Wybrano ','Selected ')+name+'.'
 }
 if(!el.matches('input,textarea,select')||el.matches('[readonly]'))return ambiguous
 const value=field![2].trim()
 if(el instanceof HTMLSelectElement){
  const found=Array.from(el.options).filter(o=>!o.disabled&&(matches(o.text,value)||matches(o.value,value)))
  if(found.length!==1)return ambiguous
  el.value=found[0].value
  el.dispatchEvent(new Event('change',{bubbles:true}))
 }else if(el instanceof HTMLInputElement&&/checkbox|radio/.test(el.type)){
  const yes=/^(tak|wlacz|yes|on)$/.test(normal(value))
  if(!yes&&!/^(nie|wylacz|no|off)$/.test(normal(value)))return ambiguous
  if(el.checked!==yes)el.click()
 }else{
  const target=el as HTMLInputElement|HTMLTextAreaElement
  const proto=target instanceof HTMLInputElement?HTMLInputElement.prototype:HTMLTextAreaElement.prototype
  const set=Object.getOwnPropertyDescriptor(proto,'value')?.set
  const before=target.value
  set?.call(target,value)
  if(!target.value||!target.validity.valid||target.maxLength>0&&value.length>target.maxLength){set?.call(target,before);return t('Sprawdź format lub zakres wartości.','Check the format or range.')}
  target.dispatchEvent(new Event('input',{bubbles:true}))
  target.dispatchEvent(new Event('change',{bubbles:true}))
 }
 return t('Sprawdź pole ','Check the field ')+label(el)+'.'
}
