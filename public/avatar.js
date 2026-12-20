const animalBuddies={fox:'小狐',cat:'小貓',panda:'熊貓',bunny:'小兔',bear:'小熊',owl:'小鴞'}
const robotBuddies={bit:'小比',nova:'諾娃',gear:'齒輪',volt:'伏特',echo:'回音',aegis:'神盾'}
const animeBuddies={momo:'桃桃',sora:'晴空',yuna:'柚奈',ren:'蓮',haru:'晴陽',kuro:'黑羽'}
const buddies={...animalBuddies,...robotBuddies,...animeBuddies}
const customFaceKeys=new Set([...Object.keys(robotBuddies),...Object.keys(animeBuddies)])
export {animalBuddies,robotBuddies,animeBuddies,buddies}
export function avatar(key,stage,gear=null,form=0){
 const wears=(id,min)=>gear?gear.includes(id):stage>=min
 const chibi=({eye,mouth='smile',outfit,trim,backHair,frontHair,accent=''})=>`${backHair}
  <ellipse cx="46" cy="75" rx="19" ry="13" fill="${outfit}" stroke="${trim}" stroke-width="1.5"/>
  <ellipse cx="26" cy="73" rx="6" ry="4.5" fill="#fff0e4" stroke="#e2bba8" stroke-width="1"/>
  <ellipse cx="66" cy="73" rx="6" ry="4.5" fill="#fff0e4" stroke="#e2bba8" stroke-width="1"/>
  <ellipse cx="37" cy="86" rx="5.5" ry="3.5" fill="${trim}"/><ellipse cx="55" cy="86" rx="5.5" ry="3.5" fill="${trim}"/>
  <path d="M36 64Q46 70 56 64" fill="none" stroke="${trim}" stroke-width="2" stroke-linecap="round"/>
  <circle cx="46" cy="43" r="28" fill="#fff3ea" stroke="#e5c1ae" stroke-width="1.4"/>
  <g><ellipse cx="31" cy="44" rx="7.2" ry="8.4" fill="#2c2233"/><ellipse cx="61" cy="44" rx="7.2" ry="8.4" fill="#2c2233"/>
   <ellipse cx="31" cy="46.5" rx="5.6" ry="5" fill="${eye}"/><ellipse cx="61" cy="46.5" rx="5.6" ry="5" fill="${eye}"/>
   <circle cx="28.6" cy="40.5" r="2.6" fill="#fff"/><circle cx="58.6" cy="40.5" r="2.6" fill="#fff"/>
   <circle cx="33.5" cy="47.5" r="1.4" fill="#fff" opacity=".9"/><circle cx="63.5" cy="47.5" r="1.4" fill="#fff" opacity=".9"/></g>
  <ellipse cx="21" cy="52" rx="4.5" ry="2.6" fill="#ff9eb5" opacity=".55"/><ellipse cx="71" cy="52" rx="4.5" ry="2.6" fill="#ff9eb5" opacity=".55"/>
  ${mouth==='cat'?'<path d="M41.5 55.5Q43.8 59 46 56Q48.2 59 50.5 55.5" fill="none" stroke="#8a4f5e" stroke-width="1.8" stroke-linecap="round"/>':'<path d="M41 55.5Q46 60 51 55.5" fill="none" stroke="#8a4f5e" stroke-width="1.8" stroke-linecap="round"/>'}
  ${frontHair}${accent}`
 const shapes={
 bear:`<g fill="#a5613e"><circle cx="19" cy="25" r="14"/><circle cx="73" cy="25" r="14"/><rect x="21" y="55" width="50" height="36" rx="17"/></g>
 <g fill="#f6bb88"><circle cx="19" cy="25" r="8"/><circle cx="73" cy="25" r="8"/><ellipse cx="46" cy="78" rx="13" ry="11"/></g>
 <rect x="11" y="20" width="70" height="49" rx="24" fill="#cd8550"/><ellipse cx="46" cy="55" rx="14" ry="11" fill="#ffdfb0"/>`,
 owl:`<path fill="#53588e" d="M11 84Q13 52 46 45T81 84L66 80Q46 98 26 80Z"/>
 <ellipse cx="46" cy="72" rx="21" ry="17" fill="#fff0cb"/>
 <path d="M34 74l4 3 4-3m8 0 4 3 4-3m-16 6 4 3 4-3" fill="none" stroke="#cf9751" stroke-width="3"/>
 <path fill="#7975ae" d="M11 14L31 23Q46 17 61 23L81 14L77 34Q88 69 46 68Q4 69 15 34Z"/>
 <g fill="#fff4d5"><circle cx="30" cy="44" r="17"/><circle cx="62" cy="44" r="17"/></g>
 <path fill="#ffb039" d="M38 50L46 60L54 50L46 46Z"/>`,
 fox:` <path fill="#c66229" d="M56 84Q84 93 94 60Q70 51 64 72Z"/>
 <path fill="#fff1d9" d="M94 60Q83 55 77 61L80 66L75 69L87 73Z"/>
 <path fill="#ec893a" d="M26 83Q23 58 46 55Q68 54 68 84Q65 93 47 88Q24 93 26 83"/>
 <ellipse cx="47" cy="78" rx="11" ry="10" fill="#fff4df"/>
 <path fill="#ef8c3a" d="M14 46Q9 33 14 13Q17 7 35 24Q45 21 57 24Q76 6 79 14Q84 31 78 45L84 51Q76 69 46 69Q16 68 8 51Z"/>
 <path fill="#923f2b" d="M18 35L18 19L30 29ZM63 29L75 19L75 35Z"/>
 <path fill="#fff3dd" d="M9 51Q31 39 46 54Q60 39 83 51Q74 69 46 69Q20 69 9 51"/>
`,
 cat:`<path d="M61 82Q92 87 84 60" fill="none" stroke="#59647f" stroke-width="10" stroke-linecap="round"/>
 <path fill="#74819b" d="M24 82Q25 55 46 56T69 82Q69 93 46 88Q24 93 24 82"/>
 <ellipse cx="46" cy="79" rx="11" ry="10" fill="#fff9ef"/>
 <path fill="#8796b2" d="M13 40L14 14Q16 7 34 23Q46 20 58 23Q77 7 78 14L79 40Q87 69 46 69Q5 69 13 40"/>
 <path fill="#ffb3aa" d="M18 31L19 18L30 26ZM62 26L73 18L74 31Z"/>
 <path fill="#fff9ef" d="M14 54Q38 56 46 36Q54 56 78 54Q71 69 46 69Q21 69 14 54"/>
 <path d="M39 24l1 5m6-6v9m7-8-1 5M5 47l12 2M6 56l11-2M87 47l-12 2M86 56l-11-2" stroke="#4e5972" stroke-width="2.5" stroke-linecap="round"/>`,
 panda:`<g fill="#343946"><ellipse cx="46" cy="75" rx="26" ry="16"/><circle cx="20" cy="27" r="13"/><circle cx="72" cy="27" r="13"/></g>
 <ellipse cx="46" cy="78" rx="15" ry="11" fill="#fffdf5"/>
 <path fill="#fffdf5" stroke="#e1dcd1" d="M11 48Q14 18 46 18Q78 18 81 48Q81 69 46 69Q11 69 11 48"/>
 <g fill="#343946"><ellipse cx="28" cy="44" rx="10" ry="12" transform="rotate(32 28 44)"/><ellipse cx="64" cy="44" rx="10" ry="12" transform="rotate(-32 64 44)"/></g>`,
 bunny:`<circle cx="70" cy="77" r="10" fill="#fffdf7"/>
 <ellipse cx="46" cy="76" rx="23" ry="15" fill="#f3d3cc"/>
 <ellipse cx="46" cy="80" rx="12" ry="10" fill="#fffbf3"/>
 <path fill="#fff8ee" stroke="#e8c4bd" d="M20 35Q1 3 16 2Q28 1 35 28Q46 25 57 28Q64 1 76 2Q91 3 72 35Q92 68 46 69Q0 68 20 35Z"/>
 <path d="M18 10L26 28M74 10L66 28" stroke="#ffa9ac" stroke-width="7" stroke-linecap="round"/>`,
 bit:`<path d="M46 22V10" stroke="#0f766e" stroke-width="3.5" stroke-linecap="round"/><circle cx="46" cy="8" r="5" fill="#2dd4bf" stroke="#0f766e" stroke-width="1.5"/>
 <rect x="12" y="34" width="6" height="18" rx="3" fill="#0f766e"/><rect x="74" y="34" width="6" height="18" rx="3" fill="#0f766e"/>
 <rect x="24" y="64" width="44" height="24" rx="10" fill="#2a9d8f" stroke="#1b6b62" stroke-width="1.5"/>
 <rect x="38" y="70" width="16" height="10" rx="4" fill="#134e4a"/><circle cx="46" cy="75" r="3" fill="#5eead4"/>
 <rect x="17" y="21" width="58" height="44" rx="15" fill="#d8f3ee" stroke="#1b6b62" stroke-width="2"/>
 <rect x="23" y="30" width="46" height="26" rx="9" fill="#0f2926"/>
 <circle cx="34" cy="43" r="4" fill="#5eead4"/><circle cx="58" cy="43" r="4" fill="#5eead4"/>
 <path d="M40 50Q46 54 52 50" fill="none" stroke="#5eead4" stroke-width="2.2" stroke-linecap="round"/>`,
 nova:`<ellipse cx="46" cy="76" rx="22" ry="13" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
 <rect x="36" y="70" width="20" height="8" rx="4" fill="#0ea5e9"/>
 <circle cx="15" cy="44" r="6" fill="#38bdf8" stroke="#0369a1" stroke-width="1.5"/><circle cx="77" cy="44" r="6" fill="#38bdf8" stroke="#0369a1" stroke-width="1.5"/>
 <rect x="17" y="19" width="58" height="47" rx="23" fill="#f8fafc" stroke="#64748b" stroke-width="1.8"/>
 <rect x="24" y="30" width="44" height="25" rx="12" fill="#0c4a6e"/>
 <path d="M30 43q4-6 8 0M54 43q4-6 8 0" fill="none" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/>
 <circle cx="31" cy="36" r="2.2" fill="#e0f2fe" opacity=".7"/>`,
 gear:`<circle cx="15" cy="43" r="8" fill="#b45309" stroke="#78350f" stroke-width="1.5"/><circle cx="15" cy="43" r="3" fill="#fde68a"/>
 <circle cx="77" cy="43" r="8" fill="#b45309" stroke="#78350f" stroke-width="1.5"/><circle cx="77" cy="43" r="3" fill="#fde68a"/>
 <rect x="22" y="64" width="48" height="24" rx="8" fill="#92400e" stroke="#451a03" stroke-width="1.6"/>
 <circle cx="46" cy="76" r="6" fill="#fbbf24" stroke="#78350f" stroke-width="1.4"/><path d="M46 76l3-3" stroke="#451a03" stroke-width="1.6" stroke-linecap="round"/>
 <rect x="18" y="21" width="56" height="44" rx="11" fill="#d97706" stroke="#78350f" stroke-width="2"/>
 <rect x="24" y="31" width="44" height="24" rx="6" fill="#29180b"/>
 <circle cx="34" cy="43" r="4.5" fill="#fcd34d"/><circle cx="58" cy="43" r="4.5" fill="#fcd34d"/>
 <circle cx="34" cy="43" r="1.8" fill="#fffbeb"/><circle cx="58" cy="43" r="1.8" fill="#fffbeb"/>
 <path d="M40 50h12" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>`,
 volt:`<path d="M28 22L18 8M64 22L74 8" stroke="#facc15" stroke-width="3.5" stroke-linecap="round"/>
 <circle cx="18" cy="8" r="3.5" fill="#fef08a"/><circle cx="74" cy="8" r="3.5" fill="#fef08a"/>
 <rect x="22" y="63" width="48" height="25" rx="9" fill="#334155" stroke="#0f172a" stroke-width="1.6"/>
 <path d="M48 67l-6 9h5l-3 9 8-11h-5z" fill="#facc15"/>
 <rect x="16" y="21" width="60" height="44" rx="12" fill="#475569" stroke="#1e293b" stroke-width="2"/>
 <rect x="22" y="31" width="48" height="23" rx="6" fill="#0f172a"/>
 <rect x="29" y="39" width="11" height="7" rx="2" fill="#fde047"/><rect x="52" y="39" width="11" height="7" rx="2" fill="#fde047"/>
 <path d="M39 50l4-2 3 2 3-2 4 2" fill="none" stroke="#facc15" stroke-width="1.8" stroke-linecap="round"/>`,
 echo:`<rect x="22" y="64" width="48" height="24" rx="12" fill="#a78bfa" stroke="#5b21b6" stroke-width="1.5"/>
 <path d="M34 78v-5m6 5v-8m6 8v-4m6 4v-9m6 9v-6" stroke="#f5d0fe" stroke-width="2.5" stroke-linecap="round"/>
 <path d="M16 42V34Q16 14 46 14T76 34V42" fill="none" stroke="#7c3aed" stroke-width="4.5" stroke-linecap="round"/>
 <rect x="9" y="33" width="10" height="22" rx="5" fill="#c4b5fd" stroke="#5b21b6" stroke-width="1.5"/>
 <rect x="73" y="33" width="10" height="22" rx="5" fill="#c4b5fd" stroke="#5b21b6" stroke-width="1.5"/>
 <rect x="18" y="22" width="56" height="43" rx="18" fill="#f3e8ff" stroke="#6d28d9" stroke-width="1.8"/>
 <rect x="24" y="31" width="44" height="25" rx="11" fill="#2e1065"/>
 <circle cx="35" cy="43" r="4" fill="#f472b6"/><circle cx="57" cy="43" r="4" fill="#f472b6"/>
 <path d="M40 50Q46 53 52 50" fill="none" stroke="#a7f3d0" stroke-width="2" stroke-linecap="round"/>`,
 aegis:`<rect x="12" y="61" width="16" height="16" rx="5" fill="#047857" stroke="#064e3b" stroke-width="1.5"/>
 <rect x="64" y="61" width="16" height="16" rx="5" fill="#047857" stroke="#064e3b" stroke-width="1.5"/>
 <path d="M22 62h48l-4 26H26z" fill="#334155" stroke="#0f172a" stroke-width="1.6"/>
 <polygon points="46,66 54,71 54,80 46,85 38,80 38,71" fill="#10b981" stroke="#a7f3d0" stroke-width="1.3"/>
 <path d="M22 22L46 15L70 22L74 52L62 64H30L18 52Z" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
 <path d="M25 34L46 31L67 34L64 50L46 54L28 50Z" fill="#064e3b"/>
 <polygon points="30,41 41,41 38,46 31,45" fill="#34d399"/><polygon points="62,41 51,41 54,46 61,45" fill="#34d399"/>`,
 momo:chibi({eye:'#ec4899',mouth:'cat',outfit:'#fdf2f8',trim:'#f472b6',
  backHair:`<ellipse cx="14" cy="52" rx="10" ry="19" transform="rotate(14 14 52)" fill="#f9a8d4" stroke="#db2777" stroke-width="1.3"/><ellipse cx="78" cy="52" rx="10" ry="19" transform="rotate(-14 78 52)" fill="#f9a8d4" stroke="#db2777" stroke-width="1.3"/>`,
  frontHair:`<path d="M16 40Q14 10 46 10Q78 10 76 40Q68 29 58 34Q52 24 46 35Q40 24 34 34Q24 29 16 40Z" fill="#fbcfe8" stroke="#ec4899" stroke-width="1.4"/>`,
  accent:`<path d="M19 31Q11 26 14 37L21 34Z" fill="#f43f5e"/><path d="M73 31Q81 26 78 37L71 34Z" fill="#f43f5e"/>`}),
 sora:chibi({eye:'#0284c7',mouth:'smile',outfit:'#e0f2fe',trim:'#0284c7',
  backHair:`<path d="M16 44Q12 66 26 69L66 69Q80 66 76 44Z" fill="#38bdf8" stroke="#0284c7" stroke-width="1.3"/>`,
  frontHair:`<path d="M16 42Q15 11 46 11Q77 11 76 42Q67 28 57 35Q46 21 34 35Q24 28 16 42Z" fill="#7dd3fc" stroke="#0284c7" stroke-width="1.4"/><path d="M46 12Q50 2 58 6Q52 10 49 14" fill="none" stroke="#0284c7" stroke-width="2.6" stroke-linecap="round"/>`,
  accent:`<path fill="#fde047" stroke="#ca8a04" stroke-width=".9" d="M64 25l2 4 4.5.5-3.3 3 1 4.5-4.2-2.2-4.2 2.2 1-4.5-3.3-3 4.5-.5Z"/>`}),
 yuna:chibi({eye:'#7c3aed',mouth:'cat',outfit:'#f5f3ff',trim:'#8b5cf6',
  backHair:`<path d="M14 40Q8 76 24 85L68 85Q84 76 78 40Z" fill="#c4b5fd" stroke="#7c3aed" stroke-width="1.3"/>`,
  frontHair:`<path d="M16 43Q16 10 46 10Q76 10 76 43Q67 26 53 35Q44 26 30 37Q22 30 16 43Z" fill="#ddd6fe" stroke="#7c3aed" stroke-width="1.4"/>`,
  accent:`<circle cx="25" cy="30" r="3.4" fill="#fde68a" stroke="#d97706" stroke-width=".9"/><circle cx="29" cy="27" r="2.2" fill="#fbcfe8"/>`}),
 ren:chibi({eye:'#2563eb',mouth:'smile',outfit:'#ccfbf1',trim:'#0f766e',
  backHair:`<path d="M16 40Q14 14 46 12Q78 14 76 40Z" fill="#2563eb"/>`,
  frontHair:`<path d="M15 41L19 25L29 14L44 10L62 12L74 23L77 41Q68 27 59 35L52 24L45 36L35 23L27 35Q21 29 15 41Z" fill="#3b82f6" stroke="#1d4ed8" stroke-width="1.4"/><path d="M44 11Q38 3 31 6" fill="none" stroke="#1d4ed8" stroke-width="2.6" stroke-linecap="round"/>`,
  accent:`<rect x="40" y="67" width="12" height="3.5" rx="1.6" fill="#0d9488"/>`}),
 haru:chibi({eye:'#d97706',mouth:'smile',outfit:'#ecfccb',trim:'#65a30d',
  backHair:`<circle cx="22" cy="29" r="11" fill="#f59e0b"/><circle cx="70" cy="29" r="11" fill="#f59e0b"/>`,
  frontHair:`<path d="M16 41Q12 22 27 16Q36 7 50 10Q67 8 74 21Q80 30 76 41Q66 28 57 35Q46 23 36 35Q25 27 16 41Z" fill="#fbbf24" stroke="#b45309" stroke-width="1.4"/>`,
  accent:`<path d="M35 67h22" stroke="#84cc16" stroke-width="2.2" stroke-linecap="round"/>`}),
 kuro:chibi({eye:'#06b6d4',mouth:'cat',outfit:'#1e293b',trim:'#14b8a6',
  backHair:`<path d="M15 44Q13 13 46 11Q79 13 77 44Z" fill="#0f172a"/>`,
  frontHair:`<path d="M15 42L21 20L36 12L50 11L68 18L77 42Q69 27 59 35L48 20L40 37L29 25Q22 30 15 42Z" fill="#334155" stroke="#0f172a" stroke-width="1.4"/>`,
  accent:`<path d="M40 65l6 6 6-6" fill="none" stroke="#2dd4bf" stroke-width="2.2" stroke-linecap="round"/>`})
 }
 return `<svg class="fox" viewBox="0 0 100 98" aria-hidden="true">
 <ellipse cx="51" cy="89" rx="39" ry="6" fill="#184c48" opacity=".2"/>
 ${form?'<g fill="'+(form===2?'#ffe590':'#b4efcc')+'" stroke="'+(form===2?'#cc883b':'#359780')+'" stroke-width="1.6"><path d="M30 84Q2 86 2 55L19 65L12 56Q31 58 30 84Z"/><path d="M61 84Q96 87 97 46L77 62L84 45Q58 56 61 84Z"/></g>':''}
 ${form===2?'<ellipse cx="46" cy="11" rx="32" ry="7" fill="none" stroke="#ffcf53" stroke-width="4"/><path fill="#fff5af" stroke="#eca130" d="M88 12l3 9 7 3-7 3-3 9-3-9-7-3 7-3Z"/>':''}
 ${gear?.includes('halo')?'<circle cx="46" cy="34" r="33" fill="none" stroke="#ffcf53" stroke-width="4" opacity=".9"/><path d="M46 -1v8M16 14l6 4M76 14l-6 4M8 36h8M84 36h-8" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/>':''}
 ${gear?.includes('galaxy')?'<path fill="#4c3d91" stroke="#c084fc" stroke-width="1.3" d="M12 88Q8 58 28 54L64 54Q84 58 80 88Q46 97 12 88Z"/><g fill="#fef08a"><circle cx="22" cy="70" r="1.8"/><circle cx="72" cy="68" r="1.6"/><circle cx="32" cy="81" r="1.4"/><circle cx="64" cy="82" r="2"/></g>':''}
 ${gear?.includes('cape')?'<path fill="#2d5fa1" stroke="#1e3a8a" stroke-width="1.2" d="M18 58Q6 72 8 88Q46 96 84 88Q86 72 74 58Z"/><path fill="#ffd458" d="M16 84Q46 91 76 84L75 88Q46 95 17 88Z"/>':''}
 ${gear?.includes('phoenix')?'<g stroke="#ea580c" stroke-width="1.2"><path fill="#f97316" d="M26 56Q2 42 8 18Q22 30 30 48Z"/><path fill="#fde047" d="M22 50Q8 40 12 24Q20 34 26 48Z"/><path fill="#f97316" d="M66 56Q90 42 84 18Q70 30 62 48Z"/><path fill="#fde047" d="M70 50Q84 40 80 24Q72 34 66 48Z"/></g>':''}
 ${shapes[key]}
 ${customFaceKeys.has(key)?'':`<g fill="${key==='panda'?'#fff':'#462e26'}"><ellipse cx="30" cy="44" rx="3" ry="4"/><ellipse cx="62" cy="44" rx="3" ry="4"/></g>${key==='panda'?'<g fill="#28212a"><circle cx="30" cy="45" r="2.2"/><circle cx="62" cy="45" r="2.2"/></g>':''}<g opacity="${key==='owl'?0:1}"><path fill="#462e26" d="M41 51Q46 48 51 51Q46 60 41 51"/>
 <path d="M38 56Q42 61 46 56Q50 61 54 56" fill="none" stroke="#693b2d" stroke-width="1.7"/></g>
 <path stroke="#f89876" stroke-width="4" stroke-linecap="round" d="M22 51h5m38 0h5"/>`}
 ${gear?.includes('glasses')?'<g fill="none" stroke="#eab308" stroke-width="2.4"><circle cx="30" cy="44" r="9.5" fill="#fffbeb" fill-opacity=".18"/><circle cx="62" cy="44" r="9.5" fill="#fffbeb" fill-opacity=".18"/><path d="M39.5 44h13M13 42l7.5 1.5M79 42l-7.5 1.5"/></g>':''}
 ${gear?.includes('hat')?'<g><ellipse cx="46" cy="24" rx="31" ry="6" fill="#8b5a2b"/><path fill="#a46c36" d="M25 23Q29 4 46 5Q63 4 67 23Z"/><rect x="25" y="18" width="42" height="4.5" rx="2" fill="#d99b52"/></g>':''}
 ${wears('scarf',1)?'<path fill="#087969" d="M24 63Q47 72 68 63L67 71L78 80L63 81L58 73Q38 76 24 70Z"/>':''}
 ${wears('star',2)?'<path fill="#ffd35b" d="M46 63l3 5 6 1-5 4 1 6-5-3-6 3 1-6-4-4 6-1Z"/>':''}
 ${wears('crown',3)?'<path fill="#ffce45" stroke="#bd732c" stroke-width="1.3" d="M33 24L29 9L40 15L46 3L52 15L63 9L59 24Z"/>':''}
 ${gear?.includes('bow')?'<path fill="#cd4256" d="M45 70Q22 55 28 81L46 75L64 81Q70 55 45 70"/><circle cx="46" cy="72" r="5" fill="#ff9c77"/>':''}
 ${gear?.includes('leaf')?'<path fill="#58b557" d="M46 23Q19 21 24 5Q45 4 46 23Q48 3 68 5Q66 22 46 23"/>':''}
 ${gear?.includes('moon')?'<path fill="#ffd458" stroke="#be7d29" d="M50 3A12 12 0 1 0 59 19Q41 23 50 3Z"/>':''}
 ${gear?.includes('emerald')?'<g><polygon points="46,60 55,69 46,81 37,69" fill="#10b981" stroke="#065f46" stroke-width="1.4"/><polygon points="46,63 51,69 46,74 41,69" fill="#a7f3d0"/></g>':''}
 ${gear?.includes('wand')?'<g><path d="M74 84L88 38" stroke="#b45309" stroke-width="3.2" stroke-linecap="round"/><path fill="#fde047" stroke="#ca8a04" stroke-width="1.2" d="M88 26l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/></g>':''}
 ${gear?.includes('shield')?'<g><path fill="#0f766e" stroke="#f59e0b" stroke-width="2" d="M6 56H24V68Q24 80 15 84Q6 80 6 68Z"/><path d="M15 61v17M10 68h10" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round"/></g>':''}
 ${gear?.includes('banner')?'<g><path d="M78 86V22" stroke="#92400e" stroke-width="3" stroke-linecap="round"/><path fill="#107867" stroke="#fbbf24" stroke-width="1.4" d="M79 25L98 33L79 44Z"/><circle cx="78" cy="21" r="2.6" fill="#fbbf24"/></g>':''}${gear?.includes('sailor')?'<path fill="#fffdf2" stroke="#285780" stroke-width="2" d="M24 19Q8 3 46 3T68 19L65 27H27Z"/><path fill="#285780" d="M25 18H68V25H25Z"/><circle cx="46" cy="13" r="5" fill="#e9aa39"/>':''}</svg>`
}
