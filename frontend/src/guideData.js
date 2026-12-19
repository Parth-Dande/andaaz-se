// Keep ingredient links attached to their original instructions when moving steps.
export function moveStep(draft,from,to){
  const steps=[...draft.steps]
  const [step]=steps.splice(from,1)
  steps.splice(to,0,step)
  return {...draft,steps,ingredients:draft.ingredients.map(item=>({
    ...item,step:steps.indexOf(draft.steps[item.step])
  }))}
}

export function guideData(draft,checks=[]){
  if(draft.steps){
    return {
      category:'Recipe',
      script:englishScript(draft.steps,draft.ingredients),
      materials:draft.ingredients.map(i=>[i.name,i.amount.trim()||'Confirm amount']),
      instructions:draft.steps.map((s,i)=>({
        label:'Step '+(i+1),body:s.text,note:s.cue,start:s.pinned??s.start,
        items:draft.ingredients.filter(item=>item.step===i).map(item=>item.name+' · '+(item.amount.trim()||'Confirm amount'))
      }))
    }
  }
  return {
    category:'Bunaai',
    materials:[['Yarn',draft.yarn],['Needles',draft.needles],['Gauge',draft.gauge],['Cast on',draft.cast_on],['Total edge stitches',draft.edges]].map(([k,v])=>[k,v===null||v===''?'Check with knitter':v]),
    instructions:[...draft.rows.map((r,i)=>({
      label:r.label,body:r.stitches+' × '+(r.repeats??'?'),start:r.start,
      note:checks[i]?.message||'Check stitch count',items:[checks[i]?.end!=null?'Count checked':'Review before knitting']
    })),...(draft.finish?[{label:'Finish',body:draft.finish,items:[]}]:[])]
  }
}

export function guideHTML(title,guide){
  const doc=document.implementation.createHTMLDocument(title)
  const add=(tag,value,parent=doc.body)=>{
    const el=doc.createElement(tag)
    el.textContent=value
    parent.append(el)
    return el
  }
  add('meta','',doc.head).setAttribute('charset','utf-8')
  const meta=add('meta','',doc.head)
  meta.name='viewport'
  meta.content='width=device-width, initial-scale=1'
  add('style',`
    body{max-width:720px;margin:5vh auto;padding:0 6%;color:#283c37;background:#fffaf1;font:18px/1.55 Georgia,serif;overflow-wrap:anywhere}
    h1{font-size:2.3em;line-height:1.1}h2{font-size:1.2em;margin-bottom:0}
    b,small{color:#853729;font:600 15px system-ui}
    section{break-inside:avoid;border-top:1px solid #e0cebb;padding:1em 0}
    p{margin:.4em 0;white-space:pre-wrap}
    @media print{body{background:white;margin:0;font-size:12pt}}
  `,doc.head)
  add('b','Andaaz Se  /  '+guide.category)
  add('h1',title)
  const list=add('ul','')
  for(const [name,value] of guide.materials)add('li',name+' — '+value,list)
  for(const s of guide.instructions){
    const section=add('section','')
    add('b',s.label,section)
    add('p',s.body,section)
    if(s.note)add('small',s.note,section)
  }
  if(guide.script){
    add('h2','English script')
    add('p',guide.script)
  }
  return '<!doctype html>'+doc.documentElement.outerHTML
}

export function englishScript(steps,ingredients=[]){
  const items=ingredients.map(item=>[item.amount.trim(),item.name.trim()].filter(Boolean).join(' ')).filter(Boolean)
  const intro=items.length?'You will need '+items.join(', ')+'. ':''
  return intro+steps.map(step=>{
    const line=step.text.trim()
    return line && !/[.!?]$/.test(line)?line+'.':line
  }).join(' ')
}
