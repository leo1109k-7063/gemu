import {studio,post,friendly} from './creative-api.js?v=3';
import {estimate} from './creative-income-math.js?v=3';
import {refreshButter,money} from './creative-butter.js?v=3';
const $=id=>document.getElementById(id),num=n=>Math.max(0,Number(n||0)),fmt=n=>num(n).toLocaleString('ko-KR');
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);if(cls)x.className=cls;x.textContent=text;return x;};
function status(s='',bad=false){$('status').textContent=s;$('status').classList.toggle('error',bad);}
function rows(node,x,estimateResult,butter){
 node.replaceChildren();const p=estimateResult;
 const info=[['받은 버터 '+fmt(butter),money(p.donation_silver)],['시간대 최고 동접 평균 '+(num(x.peak_sum)/24).toFixed(2)+'명',money(p.peak_silver)],['누적 고유 이용자 '+fmt(x.cumulative_players)+'명 · 지급 대상 '+fmt(p.new_player_coins)+'명',fmt(p.new_player_coins)+'코인'],['일일 활성 시간 '+(num(x.active_seconds)/60).toFixed(1)+'분',fmt(p.playtime_coins)+'코인'],['일일 재방문 '+fmt(x.returning_players)+'명',fmt(p.returning_coins)+'코인']];
 for(const [a,b] of info){const d=el('div');d.append(el('span',a),el('strong',b));node.append(d);}
}
function hourly(arr){const out=$('hourly');out.replaceChildren();const values=Array.from({length:24},(_,i)=>num(arr?.[i])),max=Math.max(1,...values);
 for(let i=0;i<24;i++){const cell=el('div','','income-hour'),bar=el('div','','income-hour-fill');bar.style.height=(values[i]/max*100)+'%';bar.style.opacity=values[i]>0?'1':'.15';cell.title=String(i).padStart(2,'0')+'시 최고 '+values[i]+'명';cell.setAttribute('aria-label',cell.title);cell.append(bar);out.append(cell);}
}
function tr(parent,items){const r=el('tr');for(const x of items)r.append(el('td',x));parent.append(r);}
let busy=false;
async function refresh(){
 if(busy)return;busy=true;$('refresh').disabled=true;
 try{const d=await studio('income'),m=d.main,a=d.today,b=d.yesterday;for(const x of [a,b])if(x.day===m.start_date)x.new_reward_players=x.cumulative_players>=3?x.cumulative_players:0;const prev=m.history.find(x=>x.income_date===b.day),today=estimate(a,m.today_butter),yesterday=prev||estimate(b,m.yesterday_butter);
 $('income-content').hidden=false;$('today-date').textContent=a.day+' · 실시간 예상';$('today-amount').textContent=money(today.total_silver);
 rows($('today-breakdown'),a,today,m.today_butter);hourly(a.hourly_peaks);
 $('all-paid').textContent=money(m.total_paid_silver);$('all-butter').textContent=fmt(m.total_butter)+' 버터';
 const preStart=b.day<m.start_date;
 $('last-state').textContent=preStart?'정산 시작 전':prev?(prev.state==='paid'?'지급 완료':prev.state==='zero'?'수익 없음':'계정 확인 필요'):'정산 대기';
 $('yesterday-date').textContent=b.day+' · '+$('last-state').textContent;$('yesterday-amount').textContent=preStart?'—':money(yesterday.total_silver);
 rows($('yesterday-breakdown'),prev||b,preStart?{donation_silver:0,peak_silver:0,new_player_coins:0,playtime_coins:0,returning_coins:0}:yesterday,prev?.donation_butter??m.yesterday_butter);
 const games=$('game-stats');games.replaceChildren();for(const g of d.games)tr(games,[g.title,(num(g.peak_sum)/24).toFixed(2)+'명',fmt(g.daily_players)+'명',fmt(g.cumulative_players)+'명',(num(g.active_seconds)/60).toFixed(1)+'분',fmt(g.returning_players)+'명']);
 if(!d.games.length)tr(games,['게임 없음','—','—','—','—','—']);
 const h=$('history');h.replaceChildren();for(const x of m.history)tr(h,[x.income_date,money(x.donation_silver),money(x.peak_silver),fmt(x.new_player_coins)+'코인',fmt(x.playtime_coins)+'코인',fmt(x.returning_coins)+'코인',money(x.total_silver),x.state==='paid'?'지급':x.state==='zero'?'없음':'계정 없음']);
 if(!m.history.length)tr(h,['정산 내역 없음','—','—','—','—','—','—','—']);
 $('retry').hidden=!d.dev;status();refreshButter().catch(()=>{});
 }catch(e){status(friendly(e),true);}finally{busy=false;$('refresh').disabled=false;}
}
if(typeof document!=='undefined'){
 $('refresh').onclick=refresh;$('retry').onclick=async()=>{if(!confirm('정산 시간이 지난 미처리 날짜만 재시도할까요?'))return;$('retry').disabled=true;try{await post('income/retry',{});await refresh();}catch(e){status(friendly(e),true);}finally{$('retry').disabled=false;}};
 refresh();
}
