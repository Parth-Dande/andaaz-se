export function isBridgeTitle(title){
  return /^half[\s‐‑–—-]+built[\s‐‑–—-]+bridge$/i.test(title.trim())
}

export const bridgeScenes=[
  'A boat carries villagers across the river to the city',
  'Kaka Ramnath guides the masons laying the foundation',
  'The village chief urges Kaka to hurry',
  'Villagers celebrate on the completed stone bridge',
  'Floodwaters tear through the bridge',
  'The villagers return to Kaka after the flood'
]

export function bridgeImage(index){
  return import.meta.env.BASE_URL+'bridge/'+(index+1)+'.jpg'
}

export async function prepareBridge(){
  await Promise.all(bridgeScenes.map(async (_,index)=>{
    const image=new Image()
    image.src=bridgeImage(index)
    await image.decode()
  }))
}
