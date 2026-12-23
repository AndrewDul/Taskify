import {tr} from './i18n'
// Use the browser's modal focus handling, even when a question opens over the editor.
function ask(message:string,action:string,initial?:string,cancelLabel=tr('Cancel')):Promise<string|null>{
 message=tr(message);action=tr(action);cancelLabel=tr(cancelLabel)
 const dialog=document.createElement('dialog')
 if(typeof dialog.showModal!=='function'){
  if(initial!==undefined)return Promise.resolve(prompt(message,initial))
  return Promise.resolve(confirm(message)?'yes':null)
 }
 if(document.querySelector('dialog.question[open]'))return Promise.resolve(null)
 dialog.className='popup question'
 const form=document.createElement('form')
 const question=document.createElement('p')
 question.id='taskifyQuestion'
 question.textContent=message
 dialog.setAttribute('aria-labelledby',question.id)
 form.append(question)
 const input=initial===undefined?null:document.createElement('input')
 if(input){
  input.value=initial??''
  input.autocomplete='off'
  input.required=true
  input.autofocus=true
  input.setAttribute('aria-labelledby',question.id)
  form.append(input)
 }
 const actions=document.createElement('div')
 actions.className='line'
 const cancel=document.createElement('button')
 cancel.type='button'
 cancel.className='soft'
 cancel.textContent=cancelLabel
 cancel.autofocus=!input
 const accept=document.createElement('button')
 accept.type='submit'
 accept.className='white'
 accept.textContent=action
 actions.append(cancel,accept)
 form.append(actions)
 dialog.append(form)
 document.body.append(dialog)
 return new Promise(resolve=>{
  let answer:string|null=null
  dialog.onclose=()=>{
   dialog.remove()
   resolve(answer)
  }
  cancel.onclick=()=>dialog.close()
  form.onsubmit=e=>{
   e.preventDefault()
   answer=input?input.value:'yes'
   dialog.close()
  }
  dialog.showModal()
  input?.select()
 })
}
export async function confirmAction(message:string,action:string,cancelLabel=tr('Cancel')){
 return (await ask(message,action,undefined,cancelLabel))!==null
}
export function askText(message:string,initial='',action=tr('Save')){
 return ask(message,action,initial)
}
