// Seoul uses the same vehicle identities, geometry and driver system as Busan.
import {createOpenTraffic} from './traffic-fleet.js?v=20270101traffic2';
export function buildTraffic(group,roadInfos,opts={}){return createOpenTraffic(group,roadInfos,{...opts,spawn:{x:0,z:190}});}
