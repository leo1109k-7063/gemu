import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { getBankToken } from './game-api.js?v=20261208bank1';
async function call(name, body={}) {
  const token=getBankToken();
  if(!token) throw new Error('BANK_AUTH_REQUIRED');
  const r=await fetch(`${SUPABASE_URL.replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,...body})});
  const data=await r.json().catch(()=>null);
  if(!r.ok||data?.ok===false)throw new Error(data?.message||'요청에 실패했어요.');
  return data;
}
export const directory=(query='',after=null)=>call('gemu_bank_directory',{p_query:query,p_after_name:after?.nickname??null,p_after_id:after?.id??null});
export const loanMove=(kind,amount,id)=>call('gemu_bank_loan_move',{p_kind:kind,p_amount:amount,p_request_id:id});
export const adminRates=()=>call('gemu_bank_admin_rates');
export const setAdminRates=(deposit,loan)=>call('gemu_bank_admin_set_rates',{p_deposit_ppm:deposit,p_loan_ppm:loan});
export const ratePercent=ppm=>String(Number(ppm)/10000)+'%';
