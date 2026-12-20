import React from 'react'

const ink='#412f36', ivory='#fff5db'
function Eye({asleep}){
  return asleep?<path d="M-10 0Q0 10 11 -1" stroke={ink} fill="none" strokeWidth="4"/>:
    <><ellipse rx="8" ry="11" fill={ink}/><circle cx="2" cy="-4" r="3.5" fill="white"/></>
}

function Turtle({skin,coat,accent,pose}){
  const moving=pose==='walk'||pose==='jump'
  return <>
    <path d="M-101 -39Q-138 -31 -147 -57Q-125 -53 -98 -70" fill={skin}/>
    {[-74,41].map(x=><ellipse key={x} cx={x} cy="-24" rx="21" ry="23" fill="#55774a"/>)}
    <path d="M8 -83Q64 -64 77 -106L114 -74Q90 -20 12 -28" fill={skin}/>
    <ellipse cx="-22" cy="-52" rx="99" ry="32" fill={accent}/>
    {[-80,36].map((x,i)=><g key={x} transform={`translate(${x} -49) rotate(${moving?(i?-31:32):0})`}>
      <path d="M-17 1Q-28 47 -12 49L24 49Q36 39 21 31L17 -3" fill={skin}/>
      <path d="M8 46L9 41M17 46L18 42" stroke={ivory} strokeWidth="4"/>
    </g>)}
    <path d="M-130 -57C-118 -196 52 -201 81 -60Q-16 -32 -130 -57" fill={coat} stroke="#385e49" strokeWidth="5"/>
    <path d="M-77 -135L-62 -101L-19 -86L20 -108L17 -142M-62 -101L-84 -53M-19 -86L-13 -49M20 -108L67 -95" stroke={accent} strokeWidth="4" opacity=".74" fill="none"/>
    <path d="M-61 -136Q-31 -157 5 -138L6 -114L-21 -99L-52 -110Z" fill={ivory} opacity=".19"/>
    <path d="M-130 -56Q-21 -33 81 -58" fill="none" stroke={accent} strokeWidth="10"/>
    <g transform="translate(99 -111)">
      <path d="M-49 -4C-41 -72 51 -65 55 -6C73 30 35 54 -13 40Q-54 29 -49 -4" fill={skin} stroke="#567c4b" strokeWidth="3"/>
      <path d="M-22 17Q18 28 57 10Q48 47 0 41Z" fill={ivory} opacity=".65"/>
      <g transform="translate(13 -11)"><Eye asleep={pose==='sleep'}/></g>
      <ellipse cx="-9" cy="10" rx="12" ry="7" fill="#e68b65" opacity=".7"/>
      <circle cx="48" cy="-2" r="3" fill={ink}/>
      <path d="M16 14Q30 29 50 14" fill="none" stroke={ink} strokeWidth="3"/>
      {[-34,-24,-13].map((x,i)=><circle key={i} cx={x} cy={-11-i*6} r="4" fill="#577d47" opacity=".55"/>)}
    </g>
  </>
}

function Rabbit({skin,coat,accent,pose}){
  const asleep=pose==='sleep', running=['jump','walk'].includes(pose)
  return <g transform={asleep?'translate(-4 0)':running?'translate(0 -25)':'translate(0 0)'}>
    <circle cx="-73" cy={asleep?-46:-65} r="29" fill={ivory}/>
    <ellipse cx="-18" cy={asleep?-54:-82} rx={asleep?79:67} ry={asleep?51:77} fill={skin}/>
    <ellipse cx="-35" cy="-46" rx="50" ry="43" fill={coat} opacity=".22"/>
    <ellipse cx={running?-93:-23} cy="-14" rx="48" ry="14" fill={skin} transform={running?'rotate(18 -93 -14)':''}/>
    <ellipse cx={running?90:54} cy={running?-52:-13} rx="36" ry="13" fill={skin} transform={running?'rotate(-22 90 -52)':''}/>
    <g transform={asleep?'translate(60 -57) rotate(19)':running?'translate(62 -130) rotate(-8)':'translate(25 -162)'}>
      {[-27,11].map((x,i)=><g key={i} transform={`translate(${x} -31) rotate(${asleep?-107+i*22:running?-59+i*22:-17+i*26})`}>
        <ellipse cy="-53" rx="21" ry="67" fill={skin} stroke="#b79577" strokeWidth="2"/>
        <ellipse cy="-57" rx="11" ry="49" fill="#ef9e91"/>
      </g>)}
      {!asleep&&<path d="M-42 26Q-47 57 -118 34L-96 61L-111 76Q-49 77 -18 40" fill={accent}/>}
      <ellipse rx="66" ry="58" fill={skin}/>
      <ellipse cx="32" cy="20" rx="39" ry="28" fill={ivory}/>
      <g transform="translate(16 -8)"><Eye asleep={asleep}/></g>
      <ellipse cx="-12" cy="13" rx="14" ry="8" fill="#e98a81" opacity=".65"/>
      <path d="M47 7Q70 2 67 11L58 18Z" fill="#974c44"/>
      <path d="M58 18Q48 34 37 20M28 16L-14 8M29 20L-16 24" fill="none" stroke={ink} strokeWidth="2.6"/>
      {!asleep&&<path d="M-49 37Q-8 63 40 44L39 62Q-6 80 -51 53Z" fill={accent}/>}
    </g>
    {!asleep&&<path d={running?'M8 -82L79 -46':'M4 -96Q7 -48 46 -57'} stroke={skin} fill="none" strokeWidth="29"/>}
  </g>
}

export default function Animal({actor,character}){
  const turtle=character.look==='turtle'
  const scale=Math.min(actor.height/(turtle?205:265),turtle?1.08:1.22)
  const x=Math.max(150*scale,Math.min(800-150*scale,actor.x))
  return <g data-species={character.look} data-pose={actor.pose} strokeLinecap="round" strokeLinejoin="round"
    transform={`translate(${x} ${actor.y}) scale(${actor.face==='left'?-scale:scale} ${scale})`}>
    <ellipse rx={turtle?135:103} ry="14" fill="#442839" opacity=".2"/>
    {turtle?<Turtle {...character} skin={character.skin===character.coat?'#adc959':character.skin} accent={character.accent==='#000000'?'#f3d680':character.accent} pose={actor.pose}/>:<Rabbit {...character} pose={actor.pose}/>}
  </g>
}
