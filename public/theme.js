const media=matchMedia('(prefers-color-scheme: dark)')
const key='daylistTheme'
export const preference=()=>localStorage.getItem(key)
export const rememberTheme=value=>localStorage.setItem(key,value)
export function showTheme(value){
 const dark=value==='dark'||(value!=='light'&&media.matches)
 document.documentElement.dataset.theme=dark?'dark':'light'
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#101a1e':'#fafbf8')
 return dark
}
export function watchTheme(update){
 media.addEventListener('change',()=>update(preference()))
 window.addEventListener('storage',e=>{if(e.key===key)update(e.newValue)})
}
