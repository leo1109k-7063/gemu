/*
 * Original geometric blueprints for the 17 rolling-stock entries.
 * All front apertures are defined in the projected front plane:
 * z = fraction of body half-width, y = fraction of floor-to-roof height.
 * spine = [height fraction, setback in metres]; edge = lateral setback.
 * Design is separated from paint, logos and interactive code.
 */
const r=(z0,y0,z1,y1,rad=.04)=>({z0,y0,z1,y1,rad});
const lens=(z,y,w,h,kind='rect',tail=false,tilt=0)=>({z,y,w,h,kind,tail,tilt});
const pair=(z,y,w,h,kind='rect',tilt=0)=>[lens(-z,y,w,h,kind,false,-tilt),lens(z,y,w,h,kind,false,tilt)];
const red=(z,y,w=.065,h=.035)=>[lens(-z,y,w,h,'round',true),lens(z,y,w,h,'round',true)];
const dual=(z0,z1,y0,y1,rad=.045)=>[r(-z1,y0,-z0,y1,rad),r(z0,y0,z1,y1,rad)];
const broad=(y0,y1,z=.77,rad=.07)=>[r(-z,y0,z,y1,rad)];
const metroSection=[[0,0],[.015,.63],[.045,.88],[.105,.97],[.24,1],[.60,1],[.80,.995],[.89,.96],[.94,.83],[.98,.55],[1,0]];
const olderSection=[[0,0],[.013,.76],[.045,.96],[.14,1],[.78,1],[.88,.98],[.93,.92],[.975,.71],[1,0]];
const streamlined=[[0,0],[.02,.66],[.065,.89],[.15,.98],[.30,1],[.55,1],[.76,.97],[.88,.87],[.95,.67],[.989,.28],[1,0]];
const expressSection=[[0,0],[.015,.64],[.07,.90],[.16,.98],[.45,1],[.66,.98],[.79,.91],[.90,.78],[.97,.51],[1,0]];
const common={section:metroSection,scale:.985,edge:.13,power:4.5,sideWindow:1.55,doorWindow:.49,doorR:.025,roofAC:2,rib:false};
const old={...common,section:olderSection,edge:.055,power:7,scale:.99,sideWindow:1.62,doorWindow:.46,doorR:.02,rib:true,roofAC:3};
const frontDoor={outer:r(-.29,.10,.29,.89,.012),win:r(-.215,.61,.215,.83,.035)};
const high={...common,section:expressSection,scale:.91,edge:2.2,power:2.2,sideWindow:1.22,doorWindow:.46,roofAC:1,skirt:true};
const inter={...common,section:streamlined,scale:.96,edge:.64,power:2.35,sideWindow:1.38,doorWindow:.55,roofAC:2,skirt:true};
export const PROFILES={
 'k1000-cho':{...old,spine:[[0,.14],[.10,.045],[.28,0],[.83,.02],[.94,.065],[1,.21]],
   windows:dual(.36,.83,.58,.83,.045),gangway:frontDoor,led:r(-.22,.901,.22,.959,.012),
   lamps:[...pair(.72,.32,.145,.077,'round'),...pair(.52,.32,.10,.054,'round')],skirtShape:'beam',mask:'none'},
 'k1000-jung':{...old,edge:.075,spine:[[0,.17],[.12,.04],[.32,0],[.78,.012],[.92,.05],[1,.24]],
   windows:dual(.35,.83,.59,.84,.024),gangway:{outer:r(-.29,.12,.29,.88,.01),win:r(-.21,.60,.21,.82,.013)},led:r(-.27,.895,.27,.955,.008),
   lamps:pair(.72,.33,.26,.069,'rect'),skirtShape:'beam',mask:'none'},
 'k1000-sin':{...common,section:olderSection,edge:.19,scale:.975,spine:[[0,.20],[.12,.04],[.33,0],[.52,.01],[.73,.13],[.88,.28],[1,.52]],
   windows:dual(.035,.78,.55,.84,.08),led:r(-.34,.877,.34,.939,.025),lamps:pair(.72,.32,.28,.073,'rect'),skirtShape:'beam',mask:'split',rib:true},
 'k3110-flat':{...common,section:olderSection,edge:.10,power:6.5,scale:.99,spine:[[0,.14],[.10,.015],[.34,0],[.79,.008],[.91,.055],[1,.17]],
   windows:dual(.018,.80,.55,.84,.035),led:r(-.39,.881,.39,.949,.013),lamps:pair(.73,.30,.30,.075,'rect'),skirtShape:'flat',mask:'split',rib:true},
 'k3110-round':{...common,section:streamlined,edge:.43,power:2.5,scale:.95,spine:[[0,.37],[.13,.09],[.33,0],[.51,.035],[.73,.18],[.88,.43],[1,.85]],
   windows:broad(.55,.85,.79,.12),led:r(-.35,.876,.35,.928,.042),lamps:pair(.72,.35,.24,.068,'rect',.10),skirtShape:'round',mask:'rim'},
 'k3110-snake':{...common,section:streamlined,edge:.28,power:3,scale:.975,spine:[[0,.27],[.12,.045],[.30,0],[.47,.075],[.70,.20],[.88,.39],[1,.67]],
   windows:broad(.48,.84,.82,.075),led:r(-.42,.864,.42,.934,.022),
   lamps:[...pair(.72,.33,.28,.095,'snake',.28),...red(.83,.43,.09,.038)],skirtShape:'round',mask:'rim'},
 'k3110-snout':{...common,edge:.31,power:3.7,scale:.98,spine:[[0,.25],[.10,.035],[.25,0],[.36,.02],[.43,.20],[.55,.39],[.78,.56],[.92,.75],[1,1.02]],
   windows:broad(.53,.84,.80,.075),led:r(-.40,.866,.40,.927,.028),lamps:[...pair(.71,.33,.14,.061,'round'),...pair(.50,.33,.115,.048,'round')],
   skirtShape:'crash',mask:'rim'},
 'k3110-cube':{...common,section:olderSection,scale:.985,edge:.12,power:8,spine:[[0,.20],[.10,.03],[.32,0],[.62,.075],[.85,.12],[.96,.24],[1,.34]],
   windows:broad(.53,.84,.77,.025),led:r(-.40,.865,.40,.919,.009),lamps:[...pair(.68,.34,.23,.029,'rect'),...pair(.85,.27,.039,.105,'rect')],skirtShape:'crash',mask:'block'},
 's1000-cho':{...old,edge:.06,spine:[[0,.15],[.11,.04],[.30,0],[.84,.015],[.94,.065],[1,.22]],
   windows:dual(.35,.84,.57,.83,.05),gangway:{outer:r(-.29,.10,.29,.89,.02),win:r(-.22,.59,.22,.82,.045)},led:r(-.31,.90,.31,.953,.018),
   lamps:pair(.72,.33,.215,.103,'round'),skirtShape:'beam',mask:'none'},
 's1000-gaej':{...common,section:streamlined,edge:.39,power:2.7,scale:.96,spine:[[0,.30],[.11,.06],[.30,0],[.51,.025],[.75,.22],[.89,.46],[1,.80]],
   windows:dual(.018,.77,.52,.83,.10),led:r(-.37,.858,.37,.923,.04),lamps:[...pair(.72,.30,.215,.103,'round'),...red(.84,.39,.08,.033)],skirtShape:'round',mask:'rim'},
 's1000-vvvf':{...common,section:streamlined,edge:.33,power:3.2,scale:.965,spine:[[0,.23],[.13,.045],[.32,0],[.56,.06],[.80,.23],[.93,.43],[1,.70]],
   windows:broad(.51,.84,.79,.095),led:r(-.34,.864,.34,.928,.029),lamps:pair(.71,.29,.245,.080,'rect'),skirtShape:'round',mask:'rim'},
 'ktx-1':{...high,length:22.60,width:2.814,noseLen:5.8,edge:2.50,power:2.3,scale:.94,
   spine:[[0,1.00],[.08,.43],[.16,.055],[.21,0],[.30,.18],[.43,.90],[.55,2.14],[.67,3.23],[.80,4.13],[.91,4.82],[1,5.62]],
   windows:[{poly:[[-.52,.68],[.52,.68],[.63,.89],[-.63,.89]],rad:.035}],led:null,lamps:pair(.51,.43,.28,.058,'rect',.10),
   skirtShape:'aero',mask:'rim',hatch:r(-.35,.08,.35,.28,.075),wind:'split'},
 'ktx-sancheon':{...high,length:22.70,width:2.814,noseLen:6.2,edge:2.82,power:2.05,scale:.94,
   spine:[[0,.96],[.09,.30],[.18,0],[.25,.035],[.37,.42],[.48,1.29],[.60,2.50],[.74,3.78],[.87,4.81],[1,6.0]],
   windows:[{poly:[[-.55,.61],[.55,.61],[.65,.86],[-.65,.86]],rad:.08}],led:null,lamps:pair(.63,.40,.26,.047,'snake',.14),
   skirtShape:'aero',mask:'rim',hatch:r(-.30,.09,.30,.22,.074)},
 'srt':{...high,length:22.70,width:2.814,noseLen:6.2,edge:2.82,power:2.05,scale:.94,
   spine:[[0,.96],[.09,.30],[.18,0],[.25,.035],[.37,.42],[.48,1.29],[.60,2.50],[.74,3.78],[.87,4.81],[1,6.0]],
   windows:[{poly:[[-.55,.61],[.55,.61],[.65,.86],[-.65,.86]],rad:.08}],led:null,lamps:pair(.63,.40,.26,.053,'snake',.14),
   skirtShape:'aero',mask:'rim',hatch:r(-.30,.09,.30,.22,.074)},
 'itx-saemaeul':{...inter,length:23.905,width:3.150,noseLen:3.05,edge:.92,power:3.0,scale:.97,
   spine:[[0,.44],[.12,.10],[.26,0],[.40,.20],[.54,.53],[.67,.99],[.82,1.51],[.93,2.20],[1,2.87]],
   windows:[{poly:[[-.63,.57],[.63,.57],[.80,.82],[-.80,.82]],rad:.06}],led:r(-.31,.85,.31,.92,.016),lamps:pair(.69,.40,.29,.045,'snake',.32),
   skirtShape:'aero',mask:'rim',hatch:r(-.28,.10,.28,.25,.035)},
 'itx-cheongchun':{...inter,length:19.50,width:3.120,noseLen:2.6,edge:.75,power:2.5,scale:.95,
   spine:[[0,.40],[.13,.09],[.29,0],[.43,.09],[.58,.40],[.72,.86],[.86,1.42],[1,2.35]],
   windows:broad(.53,.81,.73,.10),led:r(-.35,.855,.35,.92,.03),
   lamps:[...pair(.67,.43,.13,.055,'round'),...pair(.67,.35,.10,.04,'round'),...red(.67,.27)],skirtShape:'pocket',mask:'rim'},
 'itx-maeum':{...inter,length:24.60,width:3.150,noseLen:3.15,edge:.84,power:3.9,scale:.965,
   spine:[[0,.35],[.12,.065],[.28,0],[.40,.035],[.51,.24],[.65,.74],[.80,1.35],[.91,2.05],[1,2.95]],
   windows:[{poly:[[-.73,.52],[.73,.52],[.82,.82],[-.82,.82]],rad:.045}],led:r(-.29,.858,.29,.915,.012),
   lamps:pair(.72,.45,.30,.043,'snake',.16),skirtShape:'crash',mask:'rim',hatch:r(-.30,.10,.30,.25,.04)}
};
export const profileFor=id=>PROFILES[id];
