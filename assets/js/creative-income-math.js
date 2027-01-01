const nval=n=>Math.max(0,Number(n||0));
export function estimate(x,butter){
 const b=nval(butter),p=nval(x.peak_sum),n=nval(x.new_reward_players),t=nval(x.active_seconds),r=nval(x.returning_players);
 const donation_silver=Math.floor(b/1000)*800,peak_silver=p>=120?Math.floor(p*500/24):0,new_player_coins=n,playtime_coins=Math.floor(t/600),returning_coins=r>=3?r:0;
 return {donation_silver,peak_silver,new_player_coins,playtime_coins,returning_coins,total_silver:donation_silver+peak_silver+(new_player_coins+playtime_coins+returning_coins)*1000};
}
