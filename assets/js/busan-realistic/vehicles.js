// Busan shared traffic fleet; exact terrain height for ground roads.
import {createOpenTraffic} from '../seoul-realistic/traffic-fleet.js?v=20270101traffic2';
import {roadTerrainHeight,WATER_Y} from './map.js?v=20261231busan8';
export function buildTraffic(group,roadInfos,opts={}){return createOpenTraffic(group,roadInfos,{...opts,spawn:{x:1780*3.04,z:-920*2.7735},groundY:(x,z)=>Math.max(roadTerrainHeight(x,z),WATER_Y+.25)+.16});}
