import React from 'react'
import {Vector} from './StoryArt'

const color=c=>/^#[0-9a-f]{6}$/i.test(c)?c:'#604838'
const noise=i=>Math.abs(Math.sin(i*119.47+19)*7823)%1
const repeat=(n,fn)=>Array.from({length:n},(_,i)=><g key={i}>{fn(i)}</g>)
function Shape({kind:k,fill:f}){
  switch(k){
    case 'board':return <><rect x="-50" y="-50" width="100" height="100" rx="8"/><rect x="-46" y="-46" width="92" height="92" rx="6" fill="none" stroke="#733418" opacity=".35"/>{repeat(14,i=><path d={'M-42 '+(i*6-39)+' q36 -2 84 0'} fill="none" stroke="#fff" opacity=".17"/>)}</>
    case 'pan':case 'pot':case 'bowl':case 'plate':return <>
      {k==='pan'&&<rect x="10" y="-6" width="40" height="12" rx="5" fill="#624034"/>}
      {k==='pot'&&<rect x="-48" y="-10" width="96" height="20" rx="8" stroke={f} strokeWidth="5" fill="none"/>}
      <g transform={k==='pan'?'translate(-12 0) scale(.74 1)':k==='pot'?'scale(.8 1)':''}>
        <circle r="49" stroke="#58443a" strokeWidth="1.5"/>
        <circle r="46" stroke="white" strokeWidth="1.2" opacity=".7"/>
        <circle r={k==='plate'?37:43} fill="#301721" opacity=".18"/>
        <circle cy="2" r={k==='plate'?35:38}/>
        <path d="M-39 -17 Q-31 -37 -11 -41" stroke="white" fill="none" strokeWidth="2" opacity=".6"/>
      </g></>
    case 'knife':return <g transform="scale(1.6 .55) rotate(-12)"><path d="M-49 0Q-42 46 13 42V-40Z" fill="#aec6cc"/><path d="M-49 0L13 -38V-22Z" fill="#fff"/><rect x="12" y="-17" width="38" height="34" rx="6"/></g>
    case 'grater':return <><rect x="-46" y="-48" width="92" height="96" rx="8" stroke="#626775" strokeWidth="3"/>{repeat(20,i=><circle cx={i%4*20-30} cy={Math.floor(i/4)*17-34} r="5" stroke="white" fill="#545661"/>)}</>
    case 'spoon':case 'whisk':return <><rect x="-8" y="-8" width="58" height="16" rx="8"/><ellipse cx="-25" rx="25" ry="49" stroke={f} fill={k==='whisk'?'none':f} strokeWidth="2"/><ellipse cx="-25" rx="20" ry="32" stroke="#47332b" strokeWidth="2" opacity=".28"/></>
    case 'root':case 'leaf':return <><path d={k==='root'?'M-2 49 Q-80 -52 0 -49 Q80 -52 -2 49':'M0 -49Q94 9 0 49Q-94 9 0 -49'}/><path d="M0 -34L0 32" stroke="#fff" opacity=".4" strokeWidth="3"/></>
    case 'pour':case 'steam':return repeat(3,i=><path d={'M'+(i*30-30)+' -45 q20 20 0 45 t0 45'} stroke={f} fill="none" strokeWidth={k==='pour'?23:7} opacity={k==='pour'?1:.72}/>)
    case 'rect':return <rect x="-50" y="-50" width="100" height="100" rx="4"/>
    case 'whole':case 'liquid':case 'ellipse':case 'powder':return <><circle r="49"/><path d="M-35 -20Q-23 -40 -6 -39" stroke="#fff" strokeWidth="5" fill="none" opacity=".45"/></>
    case 'slices':return repeat(7,i=><g transform={'translate('+((i%4)*20-30+(i>3?8:0))+' '+(i<4?-13:15)+') rotate('+(noise(i)*60-30)+')'}>
      <ellipse rx="16" ry="25" stroke="#6e3e32" strokeWidth="1.2"/>
      <ellipse rx="12" ry="21" stroke="#fff" fill="none" strokeWidth="2" opacity=".65"/>
      <ellipse rx="8" ry="16" fill="#fff" opacity=".32"/>
    </g>)
    case 'cubes':case 'grains':case 'shreds':case 'bubbles':
      return repeat(({cubes:18,bubbles:14,grains:95,shreds:85})[k],i=>{
        const r=Math.sqrt(noise(i))*39
        return <g transform={'translate('+r*Math.cos(i*2.4)+' '+r*Math.sin(i*2.4)+') rotate('+noise(i+20)*160+')'} stroke="#5a3027" strokeOpacity=".23" strokeWidth=".7">
          {k==='cubes'?<rect x="-9" y="-9" width="18" height="18" rx="3"/>:k==='bubbles'?<circle r="6" stroke={f} strokeWidth="2" strokeOpacity=".8" fill="none"/>:<ellipse rx={k==='shreds'?10:5} ry={2}/>}
          <path d="M-3 -1h5" stroke="#fff" strokeOpacity=".45"/>
        </g>
      })
    default:return null
  }
}

// Fit the returned composition, including custom paths, without changing the scene.
function visibleDetail(line,objects){
  if(!line.width)return true
  const xs=new Set(line.points.map(p=>p[0])),ys=new Set(line.points.map(p=>p[1]))
  // Outline boxes duplicate object bounds. Free strokes should touch their subject.
  if(xs.size===2&&ys.size===2&&line.points.length>=5)return false
  return line.points.some(([x,y])=>objects.some(o=>Math.abs(x-o.x)<=o.w/2+8&&Math.abs(y-o.y)<=o.h/2+8))
}
function frame(p){
  const points=p.objects.flatMap(({x,y,w,h})=>[[x-w/2,y-h/2],[x+w/2,y+h/2]])
  for(const path of p.paths)points.push(...path.points)
  const bounds=axis=>{
    const values=points.map(point=>point[axis])
    const low=Math.min(...values),high=Math.max(...values)
    return [(low+high)/2,high-low]
  }
  const [x,w]=bounds(0),[y,h]=bounds(1)
  const sx=Math.min(690/w,490/h),sy=Math.min(490/h,sx*1.42)
  return 'translate(400 300) scale('+sx+' '+sy+') translate('+(-x)+' '+(-y)+')'
}

export default React.memo(function CookingArt({picture:p}){
  if(!p)return null
  const paths=p.paths.filter(line=>visibleDetail(line,p.objects))
  return <svg className="cookingArt" role="img" aria-label={p.description} viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
    <rect width="800" height="600" rx="26" fill={color(p.background)}/>
    {repeat(60,i=><path d={'M24 '+(10+i*9.8)+'q340 '+noise(i)*15+' 752 0'} fill="none" stroke="#893709" opacity=".06" strokeWidth="2"/>)}
    <g transform={frame({...p,paths})}>
    {p.objects.slice(0,24).map(({x,y,w,h,color:c,kind},i)=>
      <g key={i} transform={'translate('+Number(x)+' '+Number(y)+') scale('+Number(w)/100+' '+Number(h)/100+')'} fill={color(c)} opacity={kind==='liquid' ? .42 : 1} strokeLinecap="round">
        {['pan','pot','bowl','plate','board','whole'].includes(kind)&&<ellipse cy="6" rx={kind==='pan'?38:48} ry="49" fill="#4a2720" opacity=".19"/>}
        <Shape kind={kind} fill={color(c)}/>
      </g>)}
    {paths.slice(0,12).map((line,i)=><Vector key={i} line={line}/>)}
    </g>
  </svg>
})
