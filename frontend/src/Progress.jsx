import React from 'react'

// Only show completed milestones. Individual AWS operations report no percentage.
export default function Progress({label,story=false}){
  const stage=label.startsWith('Translating')?1:label.startsWith('Writing')?2:(label.startsWith('Illustrating')||label==='Preparing illustrations')?3:null
  const count=story?3:2
  const page=label.match(/(?:page|step) (\d+) of (\d+)/)
  const value=page?2+(Number(page[1])-.5)/Number(page[2]):stage?stage-.5:undefined
  return <div className="workProgress" role="status">
    <div>{label}{stage&&<small>Step {stage} of {count}</small>}</div>
    <progress aria-label={label} max={count} value={value}/>
  </div>
}
