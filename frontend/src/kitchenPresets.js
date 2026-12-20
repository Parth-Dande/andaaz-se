// Reusable technique diagrams. These contain no recipe data and never call AWS.
const prop=(kind,x,y,w,h,color)=>({kind,x,y,w,h,color})
const preset=(description,...objects)=>({description,objects,background:'#f9ecd5',paths:[]})
const bowl=prop('bowl',360,305,396,370,'#438580')
const spoon=prop('spoon',510,285,300,86,'#b97544')
const pan=prop('pan',405,300,570,404,'#38505c')
const steam=prop('steam',332,180,120,127,'#ffffff')
const board=prop('board',400,300,560,364,'#d69c67')
const techniques=[
  [/\b(grate|shred|zest)\w*\b/i,preset('Grating on a board',board,prop('grater',310,297,178,265,'#aebbb8'),prop('shreds',510,356,154,126,'#f6ca73'))],
  [/\b(cut|chop|slice|dice|peel|mince)\w*\b/i,preset('Cutting board and knife',board,prop('knife',390,210,255,90,'#43675e'),prop('cubes',380,370,238,135,'#f6d383'))],
  [/\b(serve|plate|garnish|cool)\w*\b/i,preset('Serving plate',prop('plate',380,310,414,414,'#4c8585'),prop('spoon',617,310,166,66,'#b07450'))],
  [/\b(boil|simmer|steam|reduce)\w*\b/i,preset('Simmering in a pot',prop('pot',332,312,510,390,'#a94832'),prop('liquid',332,312,309,291,'#f7bb54'),prop('bubbles',330,327,251,202,'#fff9ed'),steam)],
  [/\b(heat|fry|roast|cook|toast|saute|sauté|brown)\w*\b/i,preset('Cooking in a skillet',pan,spoon,steam)],
  [/\b(whisk|beat)\w*\b/i,preset('Whisking in a bowl',bowl,prop('whisk',466,305,310,115,'#533b38'))]
]
const preparation=preset('Preparation utensils',bowl,spoon)
export function stepPicture(step){
  return step?.picture||techniques.find(([action])=>action.test(step?.text))?.[1]||preparation
}
