import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { getBankToken } from './game-api.js';
export async function testCenter(action='list',data={}) {
 const token=getBankToken(); if(!token) throw Error('홈에서 다시 로그인해 주세요.');
 const r=await fetch(`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/gemu_test_center_20261209`,{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,p_action:action,p_data:data})});
 const j=await r.json(); if(!r.ok||!j.ok) throw Error(j.message||'요청 실패'); return j;
}
