import { testerStatus, testerError } from '../tester-api.js?v=63';
const gate=document.getElementById('tester-gate'), content=document.getElementById('tester-content'), status=document.getElementById('tester-status');
let generation=0;
async function check(){
  const seq=++generation; content.hidden=true;gate.hidden=false;status.textContent='권한 확인 중…';
  try {
    const role=await testerStatus(); if(seq!==generation)return;
    if(role.allowed===true){content.hidden=false;gate.hidden=true;}else status.textContent='Tester 또는 Developer 권한이 있는 계정만 이용할 수 있습니다.';
  } catch(e){if(seq===generation)status.textContent=testerError(e);}
}
window.addEventListener('pageshow',check);
window.addEventListener('focus',check);
window.addEventListener('storage',check);
check();
