// Both the model and the offline parser can only propose a known adjustment.
// The user's complaint itself is never used as the saved rule.
export const adjustments={
 warm:['voice','Mów do mnie swobodnie.','Use a friendly tone.'],
 direct:['voice','Mów do mnie rzeczowo.','Use a matter-of-fact tone.'],
 neutral:['voice','Wróć do neutralnego tonu.','Use a neutral tone.'],
 brief:['length','Odpowiadaj krótko.','Keep replies short.'],
 detail:['length','Podawaj więcej szczegółów.','Give me more detail.'],
 single:['priorities','Proponuj jedno zadanie naraz.','Suggest one task at a time.'],
 multiple:['priorities','Proponuj kilka zadań naraz.','Suggest multiple tasks at a time.'],
 shortStudy:['sessions','Domyślna sesja nauki trwa 25 minut.','Use 25 minutes for study sessions by default.'],
 regularStudy:['sessions','Domyślna sesja nauki trwa 45 minut.','Use 45 minutes for study sessions by default.'],
 later:['time-general','Wolę planować zadania wieczorem.','I prefer to plan tasks in the evening.'],
 earlier:['time-general','Wolę planować zadania rano.','I prefer to plan tasks in the morning.']
} as const
export type Adjustment=keyof typeof adjustments
export function adjustmentFor(note:string){
 return (Object.keys(adjustments) as Adjustment[]).find(k=>adjustments[k][1]===note||adjustments[k][2]===note)
}
export function hasRule(notes:string[],rule:Adjustment){
 const [,pl,en]=adjustments[rule]
 return notes.includes(pl)||notes.includes(en)
}
export function proposeAdjustment(rule:Adjustment,pl:boolean){
 return {text:pl?'Czy stosować tę zasadę przy kolejnych planach?':'Use this preference for future plans?',
  change:{memory:adjustments[rule][pl?1:2]}}
}
export function feedback(s:string){
 if(/nie zapamietuj|nie zapisuj|don['’]?t (remember|save)|do not (remember|save)|tylko dzis|just (today|this once)|nie denerwuje|nie przeszkadza|doesn['’]?t bother/.test(s))return
 const pl=/denerwu|irytuj|przeszkadza|wkurza|nie lubie|mecza|pisz|odpowi|proponuj|pokazuj|wole|za (dlugo|duzo)|zbyt|sesje|krocej|zadani/.test(s)
 const pick=(k:Adjustment)=>proposeAdjustment(k,pl)
 if(/^(?:prosze |please )?(?:pisz krocej|krocej|odpowiadaj (?:krocej|krotko|zwiezle)|be (?:brief|concise)|keep (?:it|your (?:replies|answers)) short|shorter (?:replies|answers))\b/.test(s))return pick('brief')
 if(/^(?:pisz (?:wiecej|dokladniej)|odpowiadaj (?:dokladniej|szczegolowo)|give me more detail|be more detailed)/.test(s))return pick('detail')
 if(/^(?:(?:pokazuj|proponuj|wole|daj mi|show me|suggest|i prefer) (?:mi |only |tylko )*(?:jedno zadanie|one task)|jedno zadanie naraz|one task at a time)\b/.test(s))return pick('single')
 if(/^(?:pokazuj|proponuj|wole|show me|suggest|i prefer) (?:mi )?(?:kilka zadan|multiple tasks)/.test(s))return pick('multiple')
 if(/^(?:wole|planuj|i prefer|use) (?:sesje nauki po |study sessions of )?45[- ]*min/.test(s))return pick('regularStudy')
 if(/^(?:wole krotsze sesje nauki|i prefer shorter study sessions|krotsze sesje nauki|shorter study sessions)/.test(s))return pick('shortStudy')
 if(!/denerwu|irytuj|przeszkadza|wkurza|nie lubie|mecza|za (?:duzo|dlug)|zbyt (?:duzo|dlug)|too (?:many|long|much|verbose)|annoy|irritat|i hate|i dislike|i don['’]?t like|frustrat/.test(s))return
 if(/odpowied|rozpisuj|piszesz|repl(?:y|ies)|answers?|verbose/.test(s)&&/dlug|duzo|long|much|verbose|rozpisuj/.test(s))return pick('brief')
 if(/zadan|lista rzeczy|tasks|to.dos/.test(s)&&/duzo|dlug|naraz|na raz|many|long|at once/.test(s))return pick('single')
 if(/sesj\w* nauk|study sessions?/.test(s)&&/dlug|long/.test(s))return pick('shortStudy')
 if(/planujesz|planowan|ukladasz|scheduling|you (?:plan|schedule)/.test(s)&&!/nie planujesz|don['’]?t (?:plan|schedule)|nigdy|never/.test(s)){
  if(/rano|porank|morning/.test(s))return pick('later')
  if(/wieczor|evening/.test(s))return pick('earlier')
 }
}
export function clarifyFeedback(s:string){
 if(/denerwuje mnie (?:to|tasky|jak|ze)|doprowadzasz mnie|irytuje mnie|nie podoba mi sie (?:to|jak|twoj)|zle (?:planujesz|ukladasz)|to mnie (?:wkurza|denerwuje)/.test(s)){
  return {text:'Co mam zmienić w planowaniu? Wybierz jedną z opcji lub opisz to po swojemu.',choices:['Pisz krócej','Jedno zadanie naraz','Krótsze sesje nauki']}
 }
 if(/you (?:annoy|frustrate) me|i (?:don['’]?t like|hate) (?:this|how you|the way you)|this is (?:annoying|frustrating)/.test(s)){
  return {text:'What should I change? Choose an option or tell me in your own words.',choices:['Be brief','One task at a time','Shorter study sessions']}
 }
}
