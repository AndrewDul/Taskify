import {blank,dateKey,done,itemSchema,monday,onDay,shift,type Plan} from './planner.ts'
import type {Reply} from './tasky.ts'

// Locale, display name, greetings, identity, introduction, dates, actions and responses.
const dictionary=`en-GB|English|hi/hello/hey/good morning/good evening|what's your name/what is your name/who are you|Hi! I’m Tasky. What shall we plan?|Today|Tomorrow|This week|Add/Create/Schedule|Meeting|Study|Remind me|Save|Cancel|Saved|No plans|i'm tired/i am tired/i'm exhausted/i am exhausted/i'm worn out|Want to check in and pick a lighter task?
pl-PL|Polski|cześć/hej/siema/witaj/dzień dobry/czesc|jak masz na imię/kim jesteś/jak się nazywasz/ja mas zna imie|Cześć! Jestem Tasky. Co dziś planujemy?|Dzisiaj/dziś|Jutro|Ten tydzień/w tym tygodniu|Dodaj/Utwórz/Zaplanuj|Spotkanie|Nauka/naukę|Przypomnij mi|Zapisz|Anuluj|Zapisano|Brak planów|jestem zmęczony/jestem zmęczona/padam z nóg/nie mam siły/jestem wykończony/jestem wykończona/brak mi energii|Może dziś coś lżejszego? Chcesz szybko ocenić swoją energię?
es-ES|Español|hola/buenos días/buenas/hey hola|cómo te llamas/quién eres/cuál es tu nombre|¡Hola! Soy Tasky. ¿Qué organizamos hoy?|Hoy|Mañana|Esta semana|Añade/Agregar/Agrega/Añadir/Crea/Programa/Agenda|Reunión|Estudiar/Estudio|Recuérdame|Guardar|Cancelar|Guardado|Sin planes|estoy cansado/estoy cansada/estoy agotado|¿Quieres revisar tu energía y elegir algo más fácil?
fr-FR|Français|bonjour/salut/bonsoir|comment tu t’appelles/comment t’appelles-tu/qui es-tu|Bonjour ! Je suis Tasky. Que prévoit-on ?|Aujourd’hui|Demain|Cette semaine|Ajoute/Ajouter/Crée/Planifie|Réunion|Étudier/Révision|Rappelle-moi|Enregistrer|Annuler|Enregistré|Rien de prévu|je suis fatigué/je suis fatiguée|Un petit bilan avant de choisir une tâche plus légère ?
ro-RO|Română|salut/bună/bună ziua|cum te cheamă/cine ești|Bună! Sunt Tasky. Ce planificăm?|Astăzi/azi|Mâine|Săptămâna aceasta|Adaugă/Creează/Programează|Întâlnire/ședință|Studiu/învățare|Amintește-mi|Salvează|Anulează|Salvat|Nimic planificat|sunt obosit/sunt obosită|Verificăm energia și alegem ceva mai ușor?
pt-PT|Português|olá/oi/bom dia|como te chamas/qual é o seu nome/quem é você|Olá! Sou o Tasky. O que vamos planear?|Hoje|Amanhã|Esta semana|Adiciona/Adicione/Adicionar/Cria/Agende|Reunião|Estudar/Estudo|Lembra-me/Me lembre|Guardar/Salvar|Cancelar|Guardado|Sem planos|estou cansado/estou cansada|Quer avaliar a sua energia e escolher algo mais leve?
de-DE|Deutsch|hallo/guten tag/moin|wie heißt du/wer bist du/wie heisst du|Hallo! Ich bin Tasky. Was planen wir heute?|Heute|Morgen|Diese Woche|Erstelle/Plane/Hinzufügen|Besprechung/Treffen|Lernen|Erinnere mich|Speichern|Abbrechen|Gespeichert|Nichts geplant|ich bin müde/ich bin erschöpft|Wie viel Energie hast du für eine leichtere Aufgabe?
it-IT|Italiano|ciao/buongiorno/salve|come ti chiami/chi sei|Ciao! Sono Tasky. Cosa pianifichiamo?|Oggi|Domani|Questa settimana|Aggiungi/Crea/Programma|Riunione|Studio/Studiare|Ricordami|Salva|Annulla|Salvato|Nessun impegno|sono stanco/sono stanca|Vuoi valutare la tua energia e scegliere qualcosa di più leggero?
cy-GB|Cymraeg|helo/bore da|beth yw dy enw/pwy wyt ti|Helo! Tasky ydw i. Beth wnawn ni heddiw?|Heddiw|Yfory|Yr wythnos hon|Ychwanega/Creu|Cyfarfod|Astudio|Atgoffa fi|Cadw|Canslo|Wedi cadw|Dim cynlluniau|dw i wedi blino/rwy'n flinedig|Hoffet ti ddewis tasg haws?
ru-RU|Русский|привет/здравствуйте|как тебя зовут/кто ты|Привет! Я Tasky. Что запланируем?|Сегодня|Завтра|На этой неделе/эта неделя|Добавь/Создай/Запланируй|Встреча/встречу|Учёба/занятие|Напомни мне/Напомни|Сохранить|Отмена|Сохранено|Планов нет|я устал/я устала|Оценим силы и выберем задачу полегче?
uk-UA|Українська|привіт/вітаю|як тебе звати/хто ти|Привіт! Я Tasky. Що заплануємо?|Сьогодні|Завтра|Цього тижня|Додай/Створи/Заплануй|Зустріч|Навчання|Нагадай мені|Зберегти|Скасувати|Збережено|Планів немає|я втомився/я втомилася|Оцінимо сили й виберемо легше завдання?
ar-SA|العربية|مرحبا/مرحباً/أهلا/السلام عليكم|ما اسمك/من أنت|مرحباً، أنا Tasky. ماذا نخطط اليوم؟|اليوم|غداً/غدا/بكرة|هذا الأسبوع|أضف/اضف/أنشئ/حدد|اجتماع|دراسة|ذكرني|حفظ|إلغاء|تم الحفظ|لا توجد خطط|أنا متعب/أنا متعبة/تعبان|هل تريد تقييم طاقتك واختيار مهمة أسهل؟
ur-PK|اردو|سلام/آداب/السلام علیکم|آپ کا نام کیا ہے/تم کون ہو|سلام! میں Tasky ہوں۔ آج کیا کرنا ہے؟|آج|کل|اس ہفتے|شامل کریں/بنائیں|ملاقات/میٹنگ|پڑھائی|یاد دلائیں|محفوظ کریں|منسوخ کریں|محفوظ ہو گیا|کوئی منصوبہ نہیں|میں تھک گیا ہوں/میں تھک گئی ہوں|کیا آپ اپنی توانائی دیکھ کر آسان کام چننا چاہیں گے؟
pa-IN|ਪੰਜਾਬੀ|ਸਤ ਸ੍ਰੀ ਅਕਾਲ/ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ|ਤੁਹਾਡਾ ਨਾਮ ਕੀ ਹੈ/ਤੁਸੀਂ ਕੌਣ ਹੋ|ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ Tasky ਹਾਂ। ਅੱਜ ਕੀ ਕਰੀਏ?|ਅੱਜ|ਕੱਲ੍ਹ/ਕੱਲ|ਇਸ ਹਫ਼ਤੇ|ਜੋੜੋ/ਬਣਾਓ|ਮੀਟਿੰਗ|ਪੜ੍ਹਾਈ|ਯਾਦ ਕਰਾਓ|ਸੰਭਾਲੋ|ਰੱਦ ਕਰੋ|ਸੰਭਾਲਿਆ ਗਿਆ|ਕੋਈ ਯੋਜਨਾ ਨਹੀਂ|ਮੈਂ ਥੱਕ ਗਿਆ ਹਾਂ/ਮੈਂ ਥੱਕ ਗਈ ਹਾਂ|ਆਪਣੀ ਊਰਜਾ ਦੇਖ ਕੇ ਸੌਖਾ ਕੰਮ ਚੁਣੀਏ?
hi-IN|हिन्दी|नमस्ते/नमस्कार|आपका नाम क्या है/तुम कौन हो|नमस्ते! मैं Tasky हूँ। आज क्या करें?|आज|कल|इस सप्ताह/इस हफ्ते|जोड़ो/जोड़ें/बनाओ|बैठक/मीटिंग|पढ़ाई|याद दिलाना/याद दिलाओ|सहेजें|रद्द करें|सहेजा गया|कोई योजना नहीं|मैं थक गया हूँ/मैं थक गई हूँ|अपनी ऊर्जा देखकर कोई आसान काम चुनें?
bn-BD|বাংলা|হ্যালো/নমস্কার|আপনার নাম কী/তোমার নাম কি|হ্যালো! আমি Tasky। আজ কী পরিকল্পনা করব?|আজ|আগামীকাল/কাল|এই সপ্তাহে|যোগ করুন/যোগ করো|মিটিং/সভা|পড়াশোনা|মনে করিয়ে দিন|সংরক্ষণ করুন|বাতিল|সংরক্ষিত|কোনো পরিকল্পনা নেই|আমি ক্লান্ত|শক্তি অনুযায়ী সহজ কোনো কাজ বেছে নেবেন?
gu-IN|ગુજરાતી|નમસ્તે/કેમ છો|તમારું નામ શું છે|નમસ્તે! હું Tasky છું. આજે શું કરીએ?|આજે|આવતીકાલે/કાલે|આ અઠવાડિયે|ઉમેરો/બનાવો|મીટિંગ|અભ્યાસ|યાદ કરાવો|સાચવો|રદ કરો|સાચવ્યું|કોઈ યોજના નથી|હું થાકી ગયો છું/હું થાકી ગઈ છું|તમારી ઊર્જા પ્રમાણે હળવું કામ પસંદ કરીએ?
zh-CN|简体中文|你好/您好/嗨|你叫什么名字/你是谁|你好！我是 Tasky。今天安排什么？|今天|明天|本周/这周|添加/新建/安排|会议/开会|学习|提醒我|保存|取消|已保存|暂无安排|我累了/我很累|想评估一下精力，选个轻松的任务吗？
zh-TW|繁體中文|哈囉/您好|你叫什麼名字/你是誰|你好！我是 Tasky。今天安排什麼？|今天|明天|本週/這週|新增/建立/安排|會議/開會|學習|提醒我|儲存|取消|已儲存|沒有安排|我好累/我累了|想評估一下精力，選個輕鬆的任務嗎？
vi-VN|Tiếng Việt|xin chào/chào bạn|bạn tên gì/bạn là ai|Xin chào! Mình là Tasky. Hôm nay mình lên kế hoạch gì?|Hôm nay|Ngày mai|Tuần này|Thêm/Tạo/Lên lịch|Cuộc họp/họp|Học|Nhắc tôi|Lưu|Hủy|Đã lưu|Chưa có kế hoạch|tôi mệt/tôi rất mệt|Bạn muốn xem mức năng lượng và chọn việc nhẹ hơn không?
fil-PH|Filipino|kumusta/kamusta/magandang umaga|ano ang pangalan mo/sino ka|Kumusta! Ako si Tasky. Ano ang plano natin?|Ngayon|Bukas|Ngayong linggo|Magdagdag/Idagdag/Gumawa|Pulong/miting|Pag-aaral|Ipaalala sa akin|I-save|Kanselahin|Nai-save|Walang plano|pagod ako|Gusto mong suriin ang lakas mo at pumili ng mas magaan na gawain?
ko-KR|한국어|안녕하세요/안녕|이름이 뭐예요/누구세요|안녕하세요! Tasky입니다. 오늘은 무엇을 계획할까요?|오늘|내일|이번 주|추가/등록/계획|회의|공부|알려줘/알림|저장|취소|저장됨|일정 없음|피곤해요/피곤해|컨디션을 확인하고 더 가벼운 일을 고를까요?
ja-JP|日本語|こんにちは/おはよう|名前は何ですか/あなたは誰|こんにちは！Taskyです。今日は何を予定しましょうか？|今日|明日|今週|追加/登録/予定|会議|勉強|リマインド/教えて|保存|キャンセル|保存しました|予定なし|疲れた/疲れました|体調を確認して、軽めの作業を選びますか？
tr-TR|Türkçe|merhaba/selam|adın ne/kimsin|Merhaba! Ben Tasky. Bugün ne planlayalım?|Bugün|Yarın|Bu hafta|Ekle/Oluştur/Planla|Toplantı|Ders|Hatırlat|Kaydet|İptal|Kaydedildi|Plan yok|yorgunum|Enerjine göre daha hafif bir iş seçelim mi?
fa-IR|فارسی|درود/سلام|اسمت چیست/اسمت چیه|سلام! من Tasky هستم. چه برنامه‌ای بریزیم؟|امروز|فردا|این هفته|اضافه کن/ایجاد کن|جلسه|مطالعه|یادآوری کن|ذخیره|لغو|ذخیره شد|برنامه‌ای نیست|خسته‌ام/خسته ام|می‌خواهی انرژی‌ات را بسنجی و کار سبک‌تری انتخاب کنی؟
so-SO|Soomaali|salaan/iska warran|magacaa/yaa tahay|Salaan! Waxaan ahay Tasky. Maxaan qorshaynaa?|Maanta|Berri|Toddobaadkan|Ku dar/Abuur|Kulan|Waxbarasho|I xasuusi|Kaydi|Jooji|Waa la kaydiyey|Qorshe ma jiro|waan daalay|Ma rabtaa inaad doorato hawl fudud?
ht-HT|Kreyòl ayisyen|bonjou/bonswa|kijan ou rele/ki moun ou ye|Bonjou! Mwen se Tasky. Kisa nou planifye?|Jodi a|Demen|Semèn sa a|Ajoute/Kreye|Reyinyon|Etidye|Fè m sonje|Anrejistre|Anile|Anrejistre|Pa gen plan|mwen fatige|Ou vle tcheke enèji w epi chwazi yon travay pi fasil?
ta-IN|தமிழ்|வணக்கம்|உங்கள் பெயர் என்ன|வணக்கம்! நான் Tasky. இன்று என்ன செய்யலாம்?|இன்று|நாளை|இந்த வாரம்|சேர்/உருவாக்கு|கூட்டம்|படிப்பு|நினைவூட்டு|சேமி|ரத்துசெய்|சேமிக்கப்பட்டது|திட்டம் இல்லை|நான் சோர்வாக இருக்கிறேன்|உங்கள் ஆற்றலுக்கு ஏற்ப எளிய பணியைத் தேர்ந்தெடுக்கலாமா?
te-IN|తెలుగు|నమస్కారం|మీ పేరు ఏమిటి|నమస్కారం! నేను Tasky. ఈరోజు ఏం చేద్దాం?|ఈరోజు|రేపు|ఈ వారం|జోడించు/సృష్టించు|సమావేశం|చదువు|గుర్తు చేయి|సేవ్ చేయి|రద్దు చేయి|సేవ్ అయింది|ప్రణాళిక లేదు|నేను అలసిపోయాను|మీ శక్తికి సరిపోయే సులభమైన పని ఎంచుకుందామా?
lt-LT|Lietuvių|labas/sveiki|koks tavo vardas|Labas! Aš Tasky. Ką planuojame?|Šiandien|Rytoj|Šią savaitę|Pridėk/Sukurk|Susitikimas|Mokymasis|Primink|Išsaugoti|Atšaukti|Išsaugota|Planų nėra|aš pavargau|Gal įvertinkime energiją ir pasirinkime lengvesnę užduotį?
sk-SK|Slovenčina|ahoj/dobrý deň|ako sa voláš|Ahoj! Som Tasky. Čo naplánujeme?|Dnes|Zajtra|Tento týždeň|Pridaj/Vytvor|Stretnutie|Štúdium|Pripomeň mi|Uložiť|Zrušiť|Uložené|Žiadne plány|som unavený/som unavená|Vyberieme niečo ľahšie podľa tvojej energie?
hu-HU|Magyar|szia/jó napot|hogy hívnak|Szia! Tasky vagyok. Mit tervezzünk?|Ma|Holnap|Ezen a héten|Adj hozzá/Hozz létre|Találkozó|Tanulás|Emlékeztess|Mentés|Mégse|Mentve|Nincs terv|fáradt vagyok|Válasszunk egy könnyebb feladatot?
bg-BG|Български|здравей/здрасти|как се казваш|Здравей! Аз съм Tasky. Какво ще планираме?|Днес|Утре|Тази седмица|Добави/Създай|Среща|Учене|Напомни ми|Запази|Отказ|Запазено|Няма планове|уморен съм/уморена съм|Да проверим ли енергията ти и да изберем по-лека задача?
ne-NP|नेपाली|नमस्ते/नमस्कार|तिम्रो नाम के हो|नमस्ते! म Tasky हुँ। के योजना बनाउने?|आज|भोलि|यो हप्ता|थप्नुहोस्/थप|बैठक|अध्ययन|सम्झाउनुहोस्|सुरक्षित गर्नुहोस्|रद्द गर्नुहोस्|सुरक्षित भयो|कुनै योजना छैन|म थाकेको छु/म थाकेकी छु|ऊर्जा हेरेर सजिलो काम छान्ने?
yue-HK|廣東話|你好呀/哈囉呀|你叫咩名|你好！我係 Tasky。今日想安排啲咩？|今日|聽日|今個星期|加個/新增|會議/開會|溫書|提我|儲存|取消|儲存咗|冇安排|我好攰/我攰啦|想唔想睇下仲有幾多精神，揀件輕鬆啲嘅事做？
sq-AL|Shqip|përshëndetje/tung|si quhesh|Përshëndetje! Jam Tasky. Çfarë do të planifikojmë?|Sot|Nesër|Këtë javë|Shto/Krijo|Takim|Studim|Më kujto|Ruaj|Anulo|U ruajt|Nuk ka plane|jam i lodhur/jam e lodhur|Të shohim sa energji ke dhe të zgjedhim diçka më të lehtë?
yo-NG|Yorùbá|ẹ n lẹ/pẹlẹ o|kí ni orúkọ rẹ|Pẹlẹ o! Tasky ni mí. Kí ni a fẹ́ ṣètò?|Lónìí|Ọ̀la|Ọ̀sẹ̀ yìí|Ṣàfikún/Ṣètò|Ìpàdé|Ẹ̀kọ́|Rán mi létí|Fi pamọ́|Fagilé|A ti fi pamọ́|Kò sí ètò|ó rẹ̀ mí|Ṣé ká yan iṣẹ́ tó rọrùn díẹ̀?
am-ET|አማርኛ|ሰላም|ስምህ ማን ነው|ሰላም! እኔ Tasky ነኝ። ምን እናቅድ?|ዛሬ|ነገ|በዚህ ሳምንት|ጨምር|ስብሰባ|ጥናት|አስታውሰኝ|አስቀምጥ|ሰርዝ|ተቀምጧል|ዕቅድ የለም|ደክሞኛል|ቀላል ሥራ እንምረጥ?
el-GR|Ελληνικά|γεια/γεια σου|πώς σε λένε|Γεια! Είμαι ο Tasky. Τι να οργανώσουμε;|Σήμερα|Αύριο|Αυτή την εβδομάδα|Πρόσθεσε/Δημιούργησε|Συνάντηση|Μελέτη|Θύμισέ μου|Αποθήκευση|Ακύρωση|Αποθηκεύτηκε|Δεν υπάρχουν σχέδια|είμαι κουρασμένος/είμαι κουρασμένη|Θέλεις να επιλέξουμε κάτι πιο εύκολο;`

export const languages=dictionary.split('\n').map(row=>{
 const [code,name,hello,identity,intro,today,tomorrow,week,add,event,study,remind,save,cancel,saved,empty,tired,ask]=row.split('|')
 return {code,name,hello,identity,intro,today,tomorrow,week,add,event,study,remind,save,cancel,saved,empty,tired,ask}
})
export type Language=typeof languages[number]
const budgetLabels=new Map([
 ['income',['Dochód','Income']],['costs',['Koszty stałe','Fixed costs']],
 ['reserve',['Rezerwa','Reserve']],['estimate',['Szacowane wydatki','Estimated spending']]
])
export const budgetLabel=(key:string,pl:boolean)=>budgetLabels.get(key)?.[pl?0:1]??key
export const primary=(s:string)=>s.split('/')[0]
export const language=(code:string)=>languages.find(l=>l.code===code)??languages.find(l=>l.code.split('-')[0]===code.split('-')[0])??languages[0]
const digits=(s:string)=>s.replace(/[٠-٩۰-۹०-९০-৯੦-੯૦-૯]/g,d=>String((d.charCodeAt(0)-('٠۰०০੦૦'.split('').find(k=>d>=k&&d.charCodeAt(0)-k.charCodeAt(0)<10)!).charCodeAt(0))))
const norm=(s:string)=>s.toLowerCase().normalize('NFC').replace(/ł/g,'l').replace(/[À-ž]/g,c=>c.normalize('NFD').replace(/\p{Mark}/gu,'')).replace(/[\u064b-\u065f]/g,'').replace(/[’‘]/g,"'").replace(/[?!,¿¡！。？،؛؟।.]+/g,' ').replace(/\s+/g,' ').trim()
const words=(s:string)=>s.split('/').map(norm)
function matches(s:string,values:string){
 return words(values).some(v=>/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}]/u.test(v)?s.includes(v):(' '+s+' ').includes(' '+v+' '))
}
const keys=['hello','identity','today','tomorrow','week','add','event','study','remind','save','cancel','tired'] as const
const signals=languages.map(lang=>({lang,fields:keys.map(k=>[k,words(lang[k])] as const)}))
export function detectLanguage(raw:string,preferred=''){
 const s=norm(raw)
 // A literal title may also be a command in another language.
 if(/^(?:stworz|utworz|dodaj|zaplanuj|przeplanuj|zmien|otworz|przenies|pokaz|zapamietaj|przypomnij|przesun)\b/.test(s))return language('pl-PL')
 if(/^(?:create|add|reschedule|move|remember|open|show)\b/.test(s))return language('en-GB')
 let best=language(preferred),score=0
 for(const {lang,fields} of signals){
  let rank=0
  for(const [key,list] of fields){
   const found=list.find(term=>/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}]/u.test(term)?s.includes(term):(' '+s+' ').includes(' '+term+' '))
   if(found)rank+=key==='identity'||key==='tired'?18:found===s?10:key==='hello'?5:3
  }
  if(lang.code==='pl-PL'&&/\b(jak|co|jestem|moje|mam|ustaw|zadanie|zaplanuj|chce|nauki|zmeczony|zmeczona|spalem|spalam|padam|czesc|jutro|prosze|ile|pokaz|dodaj|przesun|przenies|sfere|utworz|usun|zmien|rachunki|zapamietaj|finanse|wydalem|wydalam|zarabiam|wydatki|termin projektu|ustalilismy|moglbys|moglabys|mozemy|porozmawiac|potrzebuje|pomoz|pomyslu|pomysl|opowiedz|wymysl|wyjasnij|dlaczego|uzasadnij|propozycje|zaproponuj|przypomnij|swoj|krotko|troche|po polsku|sluchaj|chcialbym|chcialabym|zrobic|skad|kto|laczy|sproboj|sprobuj|inaczej)\b/.test(s))rank+=5
  if(lang.code==='en-GB'&&/\b(what|i'm|my|i am|please|show|plan my|i have|bills|can you)\b/.test(s))rank+=4
  if(rank>score||rank===score&&rank>0&&lang.code===preferred){best=lang;score=rank}
 }
 return best
}
// Common function words tell Polish and English apart in ordinary sentences.
// Words that exist in both, such as "to" and "do", do not count.
const polishWords=new Set('jest nie sie jak co na za od dla mam ma moj moja moje mi mnie czy ile kiedy gdzie jutro dzis dzisiaj wczoraj teraz potem jeszcze tylko tez oraz albo ale zeby chce prosze daj mozesz pokaz ustaw dodaj zmien usun otworz zamknij przenies przesun zaplanuj zapamietaj zapomnij anuluj tak dobra przypomnij wszystko tego ten ta te ktory po przed przez bez pod przy we ze'.split(' '))
const englishWords=new Set('the and is are my me you your what when where how for with at of it this that can could please today tomorrow yesterday now then only also but want need show set add change remove open close move plan remember forget cancel yes have has i\'m i\'d all from by not don\'t after before'.split(' '))
export function messageLanguage(raw:string,current:Language){
 if(/[ąćęłńśźż]/i.test(raw))return language('pl-PL')
 const list=norm(raw).split(/[^\p{L}']+/u),count=(set:Set<string>)=>list.filter(w=>set.has(w)).length
 const pl=count(polishWords),en=count(englishWords)
 if(pl!==en)return language(pl>en?'pl-PL':'en-GB')
 return pl?current:detectLanguage(raw,current.code)
}
export const exact=(s:string,values:string)=>words(values).includes(norm(s))
// Only repair the first command, never a title, an amount or a confirmation.
import {repairCommand} from './repair.ts'
export function repairInput(raw:string){
 const fixes:Record<string,string>={dodja:'dodaj',doaj:'dodaj',doddaj:'dodaj',dodajj:'dodaj',zaplanu:'zaplanuj',zaplnauj:'zaplanuj',ustwa:'ustaw',pokza:'pokaż',przypomij:'przypomnij',czsec:'cześć',czes:'cześć',helllo:'hello',shwo:'show',scheduel:'schedule',remidn:'remind',adad:'add',addd:'add'}
 return repairCommand(raw).replace(/^(?:tasky[ ,!]+)?([a-z]+)(?=\s|$|[!?])/i,(match,word)=>Object.hasOwn(fixes,word.toLowerCase())?fixes[word.toLowerCase()]:match)
}
export function fatigue(raw:string,l:Language){
 const s=norm(raw)
 if(/(?:nie (?:jestem |czuje sie )?(?:juz |wcale |bardzo |az tak )*(?:zmecz|wykoncz)|nie (?:jestem )?senn|not (?:at all |very |that )?(?:tired|exhausted|sleepy)|no estoy (?:muy )?(?:cansad|agotad)|pas (?:tres )?fatigue|nicht mude|не устал|不累|jestem wypoczet|mam duzo energii|i feel rested|i'm rested)/.test(s))return 'fine'
 if(/^(?:(?:on|ona|moj kolega|moja kolezanka|dziecko) jest |(?:he|she|they|you) (?:is|are) )/.test(s))return ''
 const sleep=s.match(/\b(?:spalem|spalam|i slept|i got) (?:tylko |jedynie |only |just )?(\d{1,2})\s*(?:h|godzin|hours?)/)
 if(sleep&&Number(sleep[1])<5)return 'low'
 if(matches(s,l.tired)||/\b(?:zmeczon[ay]|wykonczon[ay]|jestem senn[ay]|padam z sil|jestem zmeczny|nie mam energii|nie wyspalem sie|nie wyspalam sie|padam ze zmeczenia|ledwo zyje|low energy|i feel drained|i(?: am|'m| feel) (?:really |so |very |a bit )?(?:tired|exhausted|drained)|i'm sleepy|i slept badly|barely slept|no energy|so tired)\b/.test(s))return 'low'
 return ''
}
export function intro(raw:string,l:Language){
 const s=norm(repairInput(raw)).replace(/^tasky /,'').replace(/ tasky$/,'')
 return exact(s,l.hello)||matches(s,l.identity)||/^(?:czesc |hej )?ja[k]? mas[z]? (?:z ?)?na imi[eę]$|^czesc task[y]?$/i.test(s)
}
export function agenda(p:Plan,l:Language,which:'today'|'tomorrow'|'week',now=new Date()):string{
 const start=which==='week'?monday(dateKey(now)):shift(dateKey(now),which==='tomorrow'?1:0)
 const lines:string[]=[]
 for(let i=0;i<(which==='week'?7:1);i++){
  const d=shift(start,i)
  for(const item of onDay(p,d).filter(item=>!done(item,d))){
   const date=new Date(d+'T12:00').toLocaleDateString(l.code,{month:'short',day:'numeric'})
   lines.push(date+' · '+(item.time?item.time+' · ':'')+(item.private||item.kind==='Medication'?'🔒':item.title))
  }
 }
 return primary(l[which])+'\n'+(lines.join('\n')||l.empty)
}
export function languageCommand(raw:string,l:Language,p:Plan,now=new Date()):Reply|null{
 if(intro(raw,l))return {text:l.intro,choices:[primary(l.today),primary(l.tomorrow),primary(l.week)]}
 const s=norm(raw)
 for(const k of ['today','tomorrow','week'] as const){
  if(exact(s,l[k]))return {text:agenda(p,l,k,now)}
 }
 if(l.code==='en-GB'||l.code==='pl-PL')return null
 const adding=matches(s,l.add),notify=matches(s,l.remind)
 const day=matches(s,l.tomorrow)?'tomorrow':matches(s,l.week)?'week':matches(s,l.today)?'today':undefined
 const input=digits(raw.normalize('NFKC')).replace(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/gi,
  (_,h,m,period)=>String(+h%12+(period.toLowerCase()==='pm'?12:0)).padStart(2,'0')+':'+(m||'00'))
 const hour=input.match(/(?:^|\D)([0-2]?\d)[:：]([0-5]\d)(?:\D|$)/)
 const event=matches(s,l.event),study=matches(s,l.study)
 if(!adding&&!notify&&!(hour&&(study||event))){
  if(day&&input.length<82&&!hour&&s.split(' ').length<=6&&!/\d/.test(input))return {text:agenda(p,l,day,now)}
  return null
 }
 const iso=input.match(/\d{4}-\d\d-\d\d/)?.[0]
 const sample=primary(l.add)+' '+primary(l.event)+' '+primary(l.tomorrow)+' 14:00'
 if((!hour&&(notify||/\d/.test(input.replace(/\d{4}-\d\d-\d\d/,''))))||day==='week'||(!iso&&!day)||hour&&Number(hour[1])>23)return {text:sample+' ?'}
 const date=iso||shift(dateKey(now),day==='tomorrow'?1:0)
 const time=hour?hour[1].padStart(2,'0')+':'+hour[2]:''
 if(dateKey(new Date(date+'T12:00'))!==date||date<dateKey(now)||time&&new Date(date+'T'+time)<=now)return {text:sample+' ?'}
 let title=input.replace(/\d{4}-\d\d-\d\d/g,'').replace(/\d{1,2}[:：]\d\d/,'')
 for(const text of [l.add,l.remind,l.tomorrow,l.today])for(const word of text.split('/')){
  const rx=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}]/u.test(word)?word:'(?<![\\p{L}\\p{M}])'+word+'(?![\\p{L}\\p{M}])'
  title=title.replace(new RegExp(rx,'giu'),' ')
 }
 title=title.trim().replace(/^(?:una?|une|la|el|um|uma|o|eine?|einen|un|le|a|o)\s+/iu,'').replace(/\s+(?:a las|à|um|alle|la|на|в|الساعة|lúc|às|o|a|को|बजे|时|点|에|ng|på|saat)[ .!?]*$/iu,'').replace(/\s+/g,' ').trim()
 if(!title)return {text:sample+' ?'}
 const item={...blank(study?'Study':event?'Event':'Task',date,study?'University':'Personal'),title,time,remind:notify}
 return itemSchema.safeParse(item).success?{text:primary(l.save)+'?',change:{items:[item]}}:{text:sample+' ?'}
}
export function help(l:Language){
 return {text:l.code==='pl-PL'?'Co chcesz zaplanować? Możesz wybrać dzień albo napisać „Dodaj naukę ROS jutro o 14:00”.':l.code==='en-GB'?'What would you like to plan? Try “Add a study session tomorrow at 14:00”.':primary(l.add)+' '+primary(l.event)+' '+primary(l.tomorrow)+' 14:00',
 choices:[primary(l.today),primary(l.tomorrow),primary(l.week)]}
}
