import {readDraftResponse,usageChanged} from './draftResponse.js'
// Called only from a recording's explicit Make recipe action.
export async function transcribeAWS(id,language,start=true){
  const url='/api/clips/'+id
  async function post(path,options={}){
    const res=await fetch(url+path,{method:'POST',...options})
    if(path==='/transcribe')usageChanged()
    const data=await readDraftResponse(res)
    return data.state
  }
  let state=start?await post('/transcribe',{
    headers:{'X-Andaaz-Action':'transcribe'},body:new URLSearchParams({language})
  }):await post('/sync')
  for(let i=0;i<150 && ['PENDING','CLEANUP'].includes(state);i++){
    await new Promise(resolve=>setTimeout(resolve,4000))
    state=await post('/sync')
  }
  if(state==='FAILED') throw Error('Transcription failed. Check the recording and try again.')
  if(state!=='DONE') throw Error('Still processing. Check status again shortly.')
}

export function transcriptWarning(text,hindi){
  if(hindi && /[\u0600-\u06ff]/.test(text)) return 'Hindi speech came back in a different script. Check the transcript or try another transcription method.'
  if(/(?:\d,?){9,}/.test(text)) return 'An unusually large number was detected. Correct the transcript before making the recipe.'
  return ''
}

// The raw transcript stays editable but never becomes the English reading view.
export function needsTranslation(draft){
  const fields=[draft.title,...draft.steps.flatMap(s=>[s.text,s.cue]),
    ...draft.ingredients.flatMap(i=>[i.name,i.amount])]
  return fields.some(field=>field && (/[^\p{Script=Latin}\P{Letter}]/u.test(field) ||
    /\b(gajar|doodh|dudh|namak|paani|pani|aloo|cheeni|haldi|mirch|pehle|phir|karo|thoda|dalo|daalo|karein|pakao|hai|hain|aur|uske|achhe|thodi)\b/i.test(field)))
}
