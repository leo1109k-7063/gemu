import {readArcadeVersion} from '../game-api.js?v=20261209version';
const row=document.getElementById('arcade-version-row');
const link=document.getElementById('arcade-version-link');
async function refresh(){
 try {const s=await readArcadeVersion();link.textContent=`현재 버전 ${s.version}`;row.classList.toggle('hidden',!s.visible||!s.version);}
 catch {row.classList.add('hidden');}
}
refresh();
window.addEventListener('pageshow', e=>{if(e.persisted)refresh();});
window.addEventListener('focus',refresh);
