export const lines={
rot:'M3 11a9 9 0 1 1 2 7M3 4v7h7',undo:'M4 5v7h7M4 12l5-5a7 7 0 1 1 5 12h-3',
cal:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',
arrow:'M5 12h14m-6-6 6 6-6 6',right:'m9 5 7 7-7 7',down:'m5 9 7 7 7-7',close:'m6 6 12 12M6 18 18 6',
sliders:'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h6m4 0h8M10 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-5 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
chart:'M3 3v18h18M6 16l5-6 3 3 7-8M16 5h5v5',
coin:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 15V9l4 4 4-4v6',
gift:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C4 8 4 3 7.5 3 10 3 12 8 12 8s2-5 4.5-5C20 3 20 8 12 8Z',
check:'M4 12l5 5L20 6',add:'M4 12h16M12 4v16',sub:'M4 12h16',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5M12 7v.5',
clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',pin:'M5 21V4m0 0c6-5 9 5 15 0v10c-6 5-9-5-15 0',
bolt:'M13 2 4 14h7l-1 8 10-13h-8Z',bag:'M4 7h16l1 14H3ZM8 9V6a4 4 0 1 1 8 0v3',
fire:'M11 2c3 5-3 7-1 9 1-1 3-2 4-5 7 6 7 15-2 15S1 13 11 2Z',
moon:'M20 14a9 9 0 0 1-10-11 9 9 0 1 0 10 11Z',snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M6 19l1-4-4-1M18 5l-1 4 4 1',
edit:'M4 15 16 3l5 5L9 20l-6 1Zm9-9 5 5',spark:'m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
pass:'M2 6h20v4a2 2 0 1 0 0 4v4H2v-4a2 2 0 0 0 0-4ZM15 6v3m0 3v1m0 3v2',
heart:'M3 10h4l2-4 2 9 3-6 1 3h6M4 7c0-5 6-6 8-2 3-4 8-3 8 2m-1 8-7 6-7-6',
grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
list:'M9 5h12M9 12h12M9 19h12M3 5l1 1 2-2M3 12l1 1 2-2M3 19l1 1 2-2'
}
function landscape(){
 let seed=819,rand=()=>((seed=seed*16807%2147483647)-1)/2147483646
 const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
 function tree(x,y,w,tone,snow){
  return `<g transform="translate(${x} ${y}) scale(${w})"><path fill="${tone}" d="M-1 0v-6h-8v-2h2v-3h2v-3h-2v-2h2v-3h2v-3h-1v-2h2v-4h1v-3h2v3h1v4h2v2H3v3h2v3h2v2H5v3h2v3h2v2H1v6z"/><path fill="${snow}" d="M-2-24v-4h1v-3h2v3h1v4H0v-1h-1v1zm-3 8v-3h2v-2h1v4h-1v1zm-2 6h2v-3h2v2h-1v2h-3z"/></g>`
 }
 function peak(x,y,s,shadow,lit,snow,ice){
 return `<g transform="translate(${x} ${y}) scale(${s})">
 <path fill="${lit}" d="M-148 120l47-39 5-12 30-16 7-11 24-13 10-13 9-1L0 0l10 7 6 12 16 9 19 23 17 5 30 28 18 4 22 30z"/>
 <path fill="${shadow}" d="M0 0l10 7 6 12 16 9 19 23 17 5 30 28 18 4 22 30H-68l26-28-21 8 40-43-11 4 16-26 6-5-4 12L2 20-3 9z"/>
 <path fill="${snow}" d="M-64 52l5-10 24-13 10-13 9-1L0 0l10 7 6 12 16 9 8 10-15-6-8-8-8-1-5-8-8 2-12 12 4-9-13 9-13 5-13 14 5-10z"/>
 <path fill="${ice}" d="M0 0l10 7 6 12 16 9 8 10-15-6-8-8-8-1-5-8-8 2-12 12 15-20zM5 25l17 15-9-4 3 12-9-15zM-31 65l22-28-6 18zM-54 76l-15 12 27-36-3 9 19-17z"/>
 </g>`}
 return `<svg class="landscape" aria-hidden="true" viewBox="0 0 400 246" preserveAspectRatio="xMaxYMax slice">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#221d49"/><stop offset=".56" stop-color="#6a56c2"/><stop offset="1" stop-color="#ef9b9b"/></linearGradient>
 <radialGradient id="mist"><stop stop-color="#ffedbc" stop-opacity=".45"/><stop offset="1" stop-color="#ffc8db" stop-opacity="0"/></radialGradient>
 <linearGradient id="fade"><stop stop-color="#171532"/><stop offset=".92" stop-color="#171532" stop-opacity="0"/></linearGradient>
 <linearGradient id="depth" x2="0" y2="1"><stop stop-color="#171532" stop-opacity="0"/><stop offset="1" stop-color="#171532" stop-opacity=".58"/></linearGradient>
 </defs>
 <rect width="400" height="246" fill="url(#sky)"/>
 <circle cx="251" cy="84" r="115" fill="url(#mist)"/>
 ${many(54,()=>`<circle cx="${Math.floor(rand()*393)}" cy="${Math.floor(rand()*123)}" r="${rand()*.9+.27}" fill="white" opacity="${.35+rand()*.55}"/>`)}
 ${[[108,68,4],[196,43,6],[343,50,4],[372,19,3],[230,100,4],[133,19,2]].map(([x,y,v])=>`<path transform="translate(${x},${y}) scale(${v/5})" d="M0-6 1-1 5 0 1 1 0 6-1 1-5 0-1-1Z" fill="#fff3d3"/>`).join('')}
 <circle cx="251" cy="75" r="35" fill="#ffebbf" opacity=".15"/>
 <circle cx="251" cy="75" r="29" fill="#ffedc5"/>
 <path d="M105 110h44l6-4h18l6-3h13l5 3h34l7 4h28l10 3H98zm90-16h19l7-3h24l3 3h12l10 3h-79zm117-16h19l8-5h13l3-2h10l8 4h19l9 4H302z" fill="#ead3ff" opacity=".4"/>
 ${peak(145,102,1.03,'#6450a7','#9684d0','#eeddfa','#b0a4e5')}
 ${peak(382,88,.94,'#5746a3','#8a71cb','#e0d3f4','#ae91d9')}
 ${peak(293,102,1.08,'#4b3b94','#9679d4','#fff0f9','#c3a6f3')}
 ${peak(232,141,.72,'#392d70','#8061be','#d6bfff','#927fc8')}
 <path d="M293 103V60" stroke="#f6ecff" stroke-width="2.4"/><circle cx="293" cy="60" r="2.65" fill="#fff1c1"/>
 <path d="M294 63c14-8 21 6 37-1l-8 9 8 6c-14 7-24-6-37 1z" fill="#ffc45b"/><path d="M294 77c11-6 23 6 37-1l-2 3c-16 6-21-6-35 0z" fill="#fb8954"/>
 <path d="M0 198L130 180 210 206 284 183 316 178 400 138V246H0Z" fill="#38296b"/>
 ${many(51,i=>{let x=i*6+109;return tree(x,203-Math.max(0,x-240)*.37+rand()*13,rand()*.62+.28,'#37296b','#7861b2')})}
 <path fill="#251f4a" d="M0 181l142-17 80 30 73 16 105-31v67H0Z"/>
 ${many(30,i=>{let x=i*9+131;return tree(x,174+Math.min(49,(x-134)*.28)-Math.max(0,x-299)*.34+rand()*11,rand()*.95+.45,'#251f4a','#614f98')})}
 <path fill="#1a1738" d="M0 194l110-4 122 43 74-16 94-23v52H0z"/>
 ${tree(374,212,2.25,'#191634','#483782')+tree(346,222,1.48,'#191634','#483782')+tree(187,224,1.78,'#191634','#483782')}
 <rect width="400" height="246" fill="url(#fade)"/><rect width="400" height="125" y="121" fill="url(#depth)"/>
 </svg>`
}


export const scenery = landscape();
