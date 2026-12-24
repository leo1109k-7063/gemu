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
const metroSection=[[0,.72],[.015,.84],[.045,.88],[.105,.97],[.24,1],[.60,1],[.80,.995],[.89,.96],[.94,.83],[.98,.69],[1,.49]];
const olderSection=[[0,.81],[.013,.90],[.045,.96],[.14,1],[.78,1],[.88,.98],[.93,.92],[.975,.79],[1,.61]];
const streamlined=[[0,.69],[.02,.83],[.065,.89],[.15,.98],[.30,1],[.55,1],[.76,.97],[.88,.87],[.95,.67],[.989,.48],[1,.37]];
const expressSection=[[0,.67],[.015,.79],[.07,.90],[.16,.98],[.45,1],[.66,.98],[.79,.91],[.90,.78],[.97,.63],[1,.44]];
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
// Longitudinal styling stations; the face/side junction width varies with height.
const refinement={
 'k1000-cho':{edge:.10,corner:3,faceFrac:[[0,.94],[.34,.97],[.8,.98],[1,.97]],glassDepth:.076,windowTrim:.94,beam:'old',brow:.035,cabSide:'square'},
 'k1000-jung':{edge:.13,corner:3.5,faceFrac:[[0,.93],[.35,.97],[.8,.97],[1,.96]],glassDepth:.067,beam:'old',brow:.022,cabSide:'square'},
 'k1000-sin':{edge:.24,corner:2.7,faceFrac:[[0,.89],[.35,.96],[.7,.96],[1,.93]],glassDepth:.053,fascia:{poly:[[-.85,.51],[.85,.51],[.85,.84],[.66,.955],[-.66,.955],[-.85,.84]],rad:.05},cabSide:'slant'},
 'k3110-flat':{edge:.12,corner:4.5,faceFrac:[[0,.94],[.35,.99],[.72,.99],[1,.96]],glassDepth:.055,fascia:{poly:[[-.87,.52],[.87,.52],[.87,.86],[.61,.97],[-.61,.97],[-.87,.86]],rad:.032},cabSide:'square'},
 'k3110-round':{edge:.47,corner:2.1,faceFrac:[[0,.82],[.33,.89],[.67,.94],[1,.90]],glassDepth:.036,fascia:{poly:[[-.86,.51],[.86,.51],[.83,.80],[.57,.944],[-.57,.944],[-.83,.80]],rad:.10},cabSide:'slant'},
 'k3110-snake':{edge:.31,corner:2.65,faceFrac:[[0,.85],[.33,.92],[.68,.97],[1,.92]],glassDepth:.038,fascia:{poly:[[-.87,.45],[.87,.45],[.86,.77],[.56,.945],[-.56,.945],[-.86,.77]],rad:.045},cabSide:'slant'},
 'k3110-snout':{edge:.40,corner:2.25,faceFrac:[[0,.82],[.25,.91],[.52,.96],[.75,.97],[1,.90]],glassDepth:.034,fascia:{poly:[[-.84,.49],[.84,.49],[.87,.82],[.66,.95],[-.66,.95],[-.87,.82]],rad:.08},cabSide:'slant'},
 'k3110-cube':{edge:.17,corner:5,faceFrac:[[0,.92],[.28,.97],[.68,.98],[1,.94]],glassDepth:.038,fascia:{poly:[[-.87,.475],[.87,.475],[.87,.85],[.64,.95],[-.64,.95],[-.87,.85]],rad:.018},cabSide:'square',beam:'modern'},
 's1000-cho':{edge:.10,corner:3.4,faceFrac:[[0,.94],[.35,.97],[.80,.98],[1,.96]],glassDepth:.078,windowTrim:.94,brow:.03,cabSide:'square'},
 's1000-gaej':{edge:.39,corner:2.3,faceFrac:[[0,.87],[.30,.92],[.70,.96],[1,.92]],glassDepth:.055,fascia:{poly:[[-.85,.48],[.85,.48],[.85,.84],[.65,.95],[-.65,.95],[-.85,.84]],rad:.07},cabSide:'slant'},
 's1000-vvvf':{edge:.35,corner:2.6,faceFrac:[[0,.85],[.34,.93],[.72,.96],[1,.93]],glassDepth:.047,fascia:{poly:[[-.86,.47],[.86,.47],[.87,.85],[.62,.95],[-.62,.95],[-.87,.85]],rad:.075},cabSide:'slant'},
 'ktx-1':{edge:3.35,corner:1.66,faceFrac:[[0,.56],[.18,.71],[.43,.86],[.69,.94],[.87,.97],[1,.95]],glassDepth:.027,windowTrim:.96,sideWindow:1.65,cabSide:'highspeed',skirt:'smooth',
   spine:[[0,1.10],[.07,.48],[.15,.09],[.22,0],[.31,.24],[.44,1.18],[.56,2.30],[.69,3.35],[.82,4.24],[.94,5.20],[1,5.79]],
   windows:[{poly:[[-.62,.685],[.62,.685],[.65,.895],[-.65,.895]],rad:.025}],
   lamps:pair(.48,.395,.31,.066,'rect'),hatch:r(-.35,.075,.35,.25,.065)},
 'ktx-sancheon':{edge:3.25,corner:2.05,faceFrac:[[0,.57],[.18,.78],[.4,.88],[.66,.94],[.88,.96],[1,.94]],glassDepth:.026,windowTrim:.96,sideWindow:1.56,cabSide:'highspeed',skirt:'smooth'},
 'srt':{edge:3.25,corner:2.05,faceFrac:[[0,.57],[.18,.78],[.4,.88],[.66,.94],[.88,.96],[1,.94]],glassDepth:.026,windowTrim:.96,sideWindow:1.56,cabSide:'highspeed',skirt:'smooth'},
 // ITX-새마을: angular swept front glazing, pronounced swept-back cheeks,
 // high centre prow, slim angled twin lamp housings and low coupling cover.
 'itx-saemaeul':{
    section:[[0,.71],[.025,.86],[.095,.96],[.30,1],[.58,.99],[.73,.965],[.87,.87],[.96,.73],[1,.55]],noseLen:2.85,edge:1.12,corner:1.52,planBlend:.24,roofY:3.75,shellBottom:.92,floorY:1.20,coachLength:23.0,
    faceFrac:[[0,.68],[.14,.83],[.33,.89],[.58,.96],[.79,.97],[1,.94]],
    spine:[[0,.50],[.09,.22],[.21,.075],[.35,0],[.49,.22],[.64,.72],[.79,1.35],[.92,2.15],[1,2.83]],
    windows:[{poly:[[-.77,.57],[-.60,.515],[0,.49],[.60,.515],[.77,.57],[.72,.82],[.54,.88],[-.54,.88],[-.72,.82]],rad:.035}],
    led:r(-.24,.892,.24,.934,.008),lamps:pair(.68,.439,.30,.048,'snake',.59),
    fascia:{poly:[[-.87,.536],[-.65,.489],[0,.458],[.65,.489],[.87,.536],[.86,.72],[.74,.87],[.57,.948],[-.57,.948],[-.74,.87],[-.86,.72]],rad:.032},
    glassDepth:.031,windowTrim:.955,sideWindow:2.04,cabSide:'itx-v',skirt:'smooth',skirtShape:'aero',hatch:r(-.34,.077,.34,.244,.06),
    doorWidth:.90,seatWindow:[.34,.65],frontColors:[[.12,'#363a3e'],[.35,'#c7c9cd'],[1.01,'#c9212b']],lowerFairing:.24,roofAC:2,
 },
 // ITX-청춘: shorter upright cab, strongly curved shoulders, vertical triple
 // lamps, full-height gangway skirt and double-deck centre passenger cars.
 'itx-cheongchun':{
    section:[[0,.73],[.025,.86],[.085,.95],[.30,1],[.60,1],[.77,.965],[.88,.88],[.96,.73],[1,.50]],length:20.405,coachLength:19.5,noseLen:1.85,edge:.61,corner:2.4,roofY:3.75,shellBottom:.92,floorY:1.17,
    faceFrac:[[0,.82],[.25,.94],[.49,.97],[.74,.96],[1,.92]],
    spine:[[0,.29],[.13,.09],[.27,0],[.43,.04],[.58,.20],[.73,.47],[.87,.95],[.95,1.43],[1,1.84]],
    windows:[{poly:[[-.73,.50],[.73,.50],[.79,.59],[.72,.81],[.57,.86],[-.57,.86],[-.72,.81],[-.79,.59]],rad:.095}],
    led:r(-.34,.875,.34,.937,.023),lamps:[...pair(.73,.405,.15,.073,'round'),...pair(.73,.31,.12,.055,'round'),...pair(.73,.237,.14,.034,'rect').map(l=>({...l,tail:true}))],
    fascia:{poly:[[-.82,.207],[.82,.207],[.88,.35],[.88,.72],[.77,.85],[.63,.953],[-.63,.953],[-.77,.85],[-.88,.72],[-.88,.35]],rad:.045},
    glassDepth:.043,windowTrim:.96,sideWindow:1.54,cabSide:'itx-round',skirt:'smooth',skirtShape:'pocket',
    hatch:r(-.31,.075,.31,.195,.055),doorWidth:1.0,seatWindow:[.32,.65],frontColors:[[.15,'#333b42'],[.82,'#bfc5c9'],[1.01,'#55a93e']],roofAC:2,lowerFairing:.19,
 },
 // ITX-마음: wide, tall more upright windscreen, squared shoulder and sharply
 // tapered lower nose; NOT a reused Saemaeul or high-speed power car.
 'itx-maeum':{
    section:[[0,.72],[.024,.86],[.078,.96],[.24,1],[.59,1],[.77,.97],[.88,.90],[.96,.75],[1,.56]],noseLen:2.02,edge:.69,corner:4.2,planBlend:.70,roofY:3.83,shellBottom:.92,floorY:1.20,
    faceFrac:[[0,.74],[.16,.86],[.36,.95],[.59,.97],[.81,.98],[1,.94]],
    spine:[[0,.39],[.10,.19],[.24,.035],[.35,0],[.49,.12],[.64,.38],[.79,.85],[.90,1.34],[1,2.01]],
    windows:[{poly:[[-.78,.51],[.78,.51],[.83,.57],[.81,.84],[.72,.88],[-.72,.88],[-.81,.84],[-.83,.57]],rad:.038}],
    led:r(-.25,.902,.25,.941,.012),lamps:pair(.73,.441,.32,.041,'snake',.29),
    fascia:{poly:[[-.89,.48],[.89,.48],[.91,.65],[.86,.87],[.66,.952],[-.66,.952],[-.86,.87],[-.91,.65]],rad:.035},
    glassDepth:.034,windowTrim:.965,sideWindow:2.00,cabSide:'itx-square',skirt:'smooth',skirtShape:'crash',hatch:r(-.37,.07,.37,.255,.06),
    doorWidth:.94,seatWindow:[.34,.66],frontColors:[[.17,'#373b40'],[.21,'#dfe1e3'],[1.01,'#c9212b']],lowerFairing:.28,roofAC:2,
 }
};
/*
 * R9 reference-derived front/side silhouettes. Not photo textures.
 * side distances are photo-estimated, using known roof height and wheel size.
 * noseSection is the actual transverse width of the lower nose, independent
 * of the passenger car's section. noseDrop extends the molded end to the rail.
 * Paired lamp pods have their own polygon openings and optical inserts.
 */
const mirror=q=>q.map(([u,t])=>[-u,t]).reverse();
const twinPod=(poly,body=false)=>[{poly,rad:.023,body},{poly:mirror(poly),rad:.023,body}];
const photoProfiles={
 'itx-saemaeul':{
   noseLen:3.70,noseTaper:.30,planTaper:[[0,1],[.15,.995],[.30,.975],[.45,.935],[.60,.88],[.75,.81],[.90,.735],[1,.70]],noseDrop:.65,edge:.65,edgeByHeight:[[0,1],[.4,1],[.65,.52],[1,.35]],corner:1.95,planBlend:.46,
   spine:[[0,.56],[.035,.28],[.11,.047],[.19,0],[.27,.09],[.36,.30],[.47,.69],[.57,1.12],[.68,1.62],[.80,2.18],[.91,2.81],[1,3.68]],
   noseSection:[[0,.48],[.025,.72],[.08,.87],[.20,.95],[.40,1],[.62,.98],[.78,.94],[.88,.85],[.96,.69],[1,.52]],
   windows:[{poly:[[-.515,.548],[.515,.548],[.635,.792],[-.635,.792]],rad:.046}],
   led:null,fascia:null,
   pods:twinPod([[.50,.385],[.76,.357],[.92,.45],[.96,.685],[.82,.616],[.65,.474]]),
   lamps:[...pair(.753,.43,.205,.091,'round'),...pair(.857,.532,.080,.067,'rect')],
   hatch:{poly:[[-.44,.025],[.44,.025],[.49,.29],[.465,.435],[-.465,.435],[-.49,.29]],rad:.053},
   hornGrilles:[[-.18,.105],[.18,.105]],
   frontStyle:'saemaeul',cabDoorDist:2.28,cabDoorWidth:.56,cabDoorTop:3.12,cabSideDist:1.54,cabSideWidth:.63,cabSideY:2.57,cabSideH:.40,
   frontBogie:4.50,axleHalf:1.15,cabWiper:'single',sideWindow:1.92,glassDepth:.030,windowTrim:.95,
   frontColors:[[.30,'#bd1828'],[1.01,'#42454b']],
 },
 'itx-cheongchun':{
   noseLen:2.23,noseDrop:.64,edge:.47,corner:2.9,planBlend:.75,
   spine:[[0,.26],[.04,.12],[.14,.07],[.27,0],[.44,.04],[.56,.21],[.68,.49],[.79,.86],[.89,1.31],[.96,1.82],[1,2.22]],
   noseSection:[[0,.76],[.04,.87],[.15,.97],[.33,1],[.50,1],[.70,.96],[.82,.88],[.90,.78],[.96,.66],[1,.49]],
   windows:[{poly:[[-.64,.557],[.64,.557],[.75,.817],[-.75,.817]],rad:.065}],
   led:{poly:[[-.46,.871],[.46,.871],[.39,.943],[-.39,.943]],rad:.018},
   fascia:{poly:[[-.655,.53],[.655,.53],[.655,.585],[.785,.665],[.78,.83],[.53,.962],[-.53,.962],[-.78,.83],[-.785,.665],[-.655,.585]],rad:.016},
   pods:twinPod([[.60,.304],[.83,.304],[.962,.41],[.955,.58],[.79,.611],[.67,.53]]),
   lamps:[...pair(.788,.535,.177,.086,'round'),...pair(.766,.426,.173,.080,'round'),...pair(.727,.342,.168,.039,'rect').map(l=>({...l,tail:true}))],
   hatch:{poly:[[-.40,.052],[.40,.052],[.46,.14],[.45,.292],[-.45,.292],[-.46,.14]],rad:.042},
   openCoupler:true,frontStyle:'cheongchun',cabDoorDist:1.89,cabDoorWidth:.57,cabDoorTop:3.25,cabSideDist:1.28,cabSideWidth:.26,cabSideY:2.58,cabSideH:.39,
   frontBogie:3.76,axleHalf:1.05,cabWiper:'low',glassDepth:.035,windowTrim:.97,
   frontColors:[[.30,'#c9ced0'],[.60,'#c9ced0'],[1.01,'#15191d']],
 },
 'itx-maeum':{
   // Broadside photo: roof transition ~4.6 m behind the nose tip.
   noseLen:4.62,noseTaper:.35,planTaper:[[0,1],[.15,.99],[.30,.96],[.45,.91],[.60,.84],[.75,.76],[.90,.685],[1,.65]],noseDrop:.66,edge:.55,edgeByHeight:[[0,1],[.4,1],[.65,.55],[1,.36]],corner:2.4,planBlend:.74,
   spine:[[0,.87],[.035,.48],[.08,.18],[.15,0],[.23,.045],[.32,.23],[.43,.69],[.55,1.34],[.67,1.95],[.80,2.63],[.90,3.32],[.96,3.92],[1,4.61]],
   noseSection:[[0,.57],[.03,.77],[.10,.90],[.24,.98],[.39,1],[.58,.985],[.74,.94],[.86,.86],[.95,.74],[1,.55]],
   windows:[{poly:[[-.50,.548],[.50,.548],[.67,.605],[.76,.768],[.65,.827],[-.65,.827],[-.76,.768],[-.67,.605]],rad:.053}],
   led:r(-.23,.89,.23,.944,.022),
   fascia:{poly:[[-.49,.435],[.49,.435],[.51,.49],[.57,.55],[.685,.605],[.80,.71],[.79,.85],[.57,.965],[-.57,.965],[-.79,.85],[-.80,.71],[-.685,.605],[-.57,.55],[-.51,.49]],rad:.014},
   pods:twinPod([[.54,.423],[.78,.402],[.942,.485],[.94,.598],[.80,.577],[.63,.509]],true),
   lamps:[...pair(.764,.506,.235,.045,'snake',.65),...pair(.771,.463,.197,.033,'snake',.65)],
   hatch:{poly:[[-.56,.018],[.56,.018],[.70,.085],[.69,.385],[.53,.421],[-.53,.421],[-.69,.385],[-.70,.085]],rad:.06},
   intake:{poly:[[-.39,.443],[.39,.443],[.47,.486],[-.47,.486]],rad:.013},
   frontStyle:'maeum',cabDoorDist:3.07,cabDoorWidth:.60,cabDoorTop:3.16,cabSideDist:2.38,cabSideWidth:.56,cabSideY:2.55,cabSideH:.32,
   frontBogie:5.12,axleHalf:1.22,cabWiper:'low',sideWindow:2.12,glassDepth:.027,windowTrim:.96,
   frontColors:[[1.01,'#bd1828']],
 },
};
/*
 * R12 plan-view profiles for the 14 non-ITX types.
 * Each station describes width relative to the original transverse section,
 * from the cab/body transition (0) to the foremost nose point (1).
 * Photo-informed estimates, not factory measurement data.
 * Older flat-faced stock retains nearly parallel sides and broad corners.
 * The high-speed power cars have a much longer, progressive taper, and a
 * continuous lower nose instead of a separate full-width pilot.
 */
const planProfiles={
 'k1000-cho':{
   noseLen:1.15,noseTaper:.035,planTaper:[[0,1],[.32,1],[.58,.997],[.78,.99],[.91,.98],[1,.965]],
   edge:.085,corner:5.8,planBlend:.18,
   spine:[[0,.14],[.10,.045],[.28,0],[.70,.005],[.83,.02],[.94,.065],[1,.21]],
 },
 'k1000-jung':{
   noseLen:1.02,noseTaper:.045,planTaper:[[0,1],[.30,1],[.55,.997],[.75,.987],[.9,.975],[1,.955]],
   edge:.105,corner:5.2,planBlend:.20,
 },
 'k1000-sin':{
   noseLen:1.60,noseTaper:.135,planTaper:[[0,1],[.18,1],[.36,.99],[.55,.97],[.72,.94],[.88,.9],[1,.865]],
   edge:.26,corner:2.65,planBlend:.48,
   spine:[[0,.20],[.12,.04],[.33,0],[.52,.02],[.73,.17],[.88,.32],[.96,.52],[1,.73]],
 },
 'k3110-flat':{
   noseLen:1.03,noseTaper:.04,planTaper:[[0,1],[.30,1],[.60,.996],[.80,.986],[.92,.973],[1,.96]],
   edge:.105,corner:5.6,planBlend:.16,
 },
 'k3110-round':{
   noseLen:1.83,noseTaper:.24,planTaper:[[0,1],[.12,1],[.28,.985],[.44,.955],[.60,.91],[.77,.848],[.91,.79],[1,.76]],
   edge:.43,corner:1.95,planBlend:.68,
   spine:[[0,.34],[.08,.16],[.16,.06],[.31,0],[.50,.05],[.65,.17],[.78,.32],[.89,.60],[.96,.93],[1,1.35]],
 },
 'k3110-snake':{
   noseLen:1.62,noseTaper:.17,planTaper:[[0,1],[.16,1],[.34,.99],[.52,.963],[.68,.925],[.84,.87],[1,.83]],
   edge:.33,corner:2.8,planBlend:.42,
   spine:[[0,.27],[.12,.045],[.30,0],[.47,.08],[.70,.22],[.86,.40],[.95,.65],[1,.98]],
 },
 'k3110-snout':{
   noseLen:1.92,noseTaper:.29,planTaper:[[0,1],[.12,1],[.28,.985],[.44,.95],[.60,.895],[.76,.83],[.90,.76],[1,.71]],
   edge:.40,corner:2.15,planBlend:.55,
   edgeByHeight:[[0,.9],[.35,1],[.58,.79],[1,.50]],
   spine:[[0,.28],[.08,.10],[.19,.022],[.27,0],[.36,.04],[.44,.23],[.55,.45],[.73,.64],[.87,.84],[.96,1.12],[1,1.52]],
 },
 'k3110-cube':{
   noseLen:1.34,noseTaper:.085,planTaper:[[0,1],[.22,1],[.42,.994],[.61,.98],[.80,.951],[1,.915]],
   edge:.15,corner:5.7,planBlend:.19,
   spine:[[0,.20],[.10,.03],[.32,0],[.62,.070],[.85,.12],[.96,.24],[1,.39]],
 },
 's1000-cho':{
   noseLen:1.15,noseTaper:.035,planTaper:[[0,1],[.35,1],[.62,.997],[.82,.987],[.94,.974],[1,.965]],
   edge:.09,corner:5.6,planBlend:.18,
 },
 's1000-gaej':{
   noseLen:1.72,noseTaper:.18,planTaper:[[0,1],[.15,1],[.32,.989],[.50,.963],[.66,.925],[.83,.865],[1,.82]],
   edge:.36,corner:2.25,planBlend:.52,
   spine:[[0,.30],[.11,.06],[.30,0],[.51,.025],[.68,.14],[.81,.29],[.91,.51],[.97,.78],[1,1.08]],
 },
 's1000-vvvf':{
   noseLen:1.73,noseTaper:.195,planTaper:[[0,1],[.15,1],[.32,.986],[.50,.957],[.67,.912],[.84,.852],[1,.805]],
   edge:.35,corner:2.45,planBlend:.54,
   spine:[[0,.23],[.13,.045],[.32,0],[.56,.06],[.78,.22],[.90,.41],[.97,.74],[1,1.13]],
 },
 'ktx-1':{
   noseLen:5.8,noseDrop:.49,noseTaper:.60,
   planTaper:[[0,1],[.10,1],[.24,.98],[.38,.93],[.51,.84],[.64,.72],[.77,.59],[.90,.46],[1,.40]],
   edge:2.05,corner:1.88,planBlend:.52,
   edgeByHeight:[[0,.75],[.24,1],[.50,.90],[.75,.48],[1,.25]],
   noseSection:[[0,.49],[.035,.58],[.11,.64],[.22,.76],[.42,.87],[.58,.91],[.72,.93],[.86,.86],[.95,.68],[1,.44]],
   lamps:pair(.52,.42,.37,.072,'rect'),
   frontBogie:4.45,
 },
 'ktx-sancheon':{
   noseLen:6.2,noseDrop:.48,noseTaper:.51,
   planTaper:[[0,1],[.12,1],[.26,.985],[.40,.94],[.54,.86],[.68,.73],[.81,.61],[.93,.52],[1,.49]],
   edge:1.93,corner:2.15,planBlend:.72,
   edgeByHeight:[[0,.74],[.25,1],[.48,.95],[.70,.58],[1,.30]],
   noseSection:[[0,.50],[.035,.61],[.10,.72],[.20,.84],[.35,.94],[.50,.96],[.67,.95],[.81,.85],[.92,.69],[1,.44]],
   lamps:pair(.64,.43,.32,.061,'snake',.18),
   frontBogie:4.45,
 },
 // SRT is derived from the Sancheon power car: the same structural envelope,
 // with its own original paint and front light configuration.
 'srt':{
   noseLen:6.2,noseDrop:.48,noseTaper:.51,
   planTaper:[[0,1],[.12,1],[.26,.985],[.40,.94],[.54,.86],[.68,.73],[.81,.61],[.93,.52],[1,.49]],
   edge:1.93,corner:2.15,planBlend:.72,
   edgeByHeight:[[0,.74],[.25,1],[.48,.95],[.70,.58],[1,.30]],
   noseSection:[[0,.50],[.035,.61],[.10,.72],[.20,.84],[.35,.94],[.50,.96],[.67,.95],[.81,.85],[.92,.69],[1,.44]],
   lamps:pair(.64,.43,.32,.068,'snake',.18),
   frontBogie:4.45,
 },
};
// R13 — independently painted front surfaces and stock-specific headlight clusters.
// Shapes are reconstructed from front and three-quarter reference photographs.
const silver='#d1d5d8',cream='#ece3cd',blue='#17468e',redPaint='#c62631',pink='#e75178',dark='#252a30',white='#f1f2f1';
const band=(a,b,color)=>({poly:[[-1.3,a],[1.3,a],[1.3,b],[-1.3,b]],color});
const zone=(color,poly)=>({color,poly});
const panel=(a,b,wa,wb,color)=>zone(color,[[-wa,a],[wa,a],[wb,b],[-wb,b]]);
const bodyPaint=(base=silver,bands=[])=>({base,roof:'#a0a5a8',roofY:3.49,skirt:'#373c40',bands});
const stripe=(y0,y1,c)=>({y0,y1,c});
const magnet=[{t:.47,c:blue},{t:1.01,c:redPaint}];
const flatSect=[[0,.84],[.06,.96],[.18,.995],[.65,1],[.84,.99],[.91,.94],[.96,.83],[1,.60]];
const curveSect=[[0,.72],[.05,.84],[.17,.96],[.35,1],[.65,1],[.82,.97],[.91,.88],[.97,.72],[1,.50]];
const oldMetro={width:3.12,roofY:3.75,shellBottom:.92,floorY:1.18,noseDrop:.31,noseLen:1.05,noseTaper:.015,planTaper:[[0,1],[.6,.998],[1,.985]],edge:.09,edgeByHeight:[[0,1],[1,1]],corner:5.8,planBlend:.16,noseSection:flatSect,fascia:null,pods:[],glassDepth:.044,windowTrim:.95,bodyPaint:bodyPaint(),doorColors:magnet,metroCab:true,cabDoorDist:1.48,cabDoorWidth:.58,cabDoorTop:3.13,cabSideDist:.57,cabSideWidth:.45,cabSideY:2.66,cabSideH:.61,hatch:r(-.47,.023,.47,.18,.05),openCoupler:true,frontMark:{rect:r(-.22,.24,.22,.32,.01),text:'KORAIL',color:white},wind:null};
const curvedMetro={...oldMetro,noseLen:1.55,noseTaper:.055,planTaper:[[0,1],[.35,1],[.65,.985],[1,.945]],noseSection:curveSect,edge:.36,corner:2.5,planBlend:.63,glassDepth:.035,spine:[[0,.34],[.09,.15],[.23,0],[.40,.01],[.57,.10],[.75,.24],[.89,.49],[1,1.22]],cabDoorDist:1.62,cabSideDist:.75,cabSideWidth:.49};
const magnetFront=[band(.15,.49,redPaint),band(.49,.97,blue),band(.54,.84,dark)];
const blueFrame=[band(.17,.47,redPaint),panel(.47,.97,.91,.65,blue),panel(.53,.84,.86,.81,dark)];
const oldGang={outer:r(-.275,.16,.275,.88,.013),win:r(-.205,.55,.205,.80,.026)};
const slitPods=(u=.70,t=.32)=>twinPod([[u-.19,t-.066],[u+.18,t-.066],[u+.18,t+.066],[u-.19,t+.066]]);
const twoRound=(z,y)=>[...pair(z-.086,y,.135,.065,'round'),...pair(z+.077,y,.105,.056,'round').map(l=>({...l,tail:true}))];
const newMask=zone(dark,[[-.54,.19],[.54,.19],[.76,.30],[.78,.78],[.63,.94],[-.63,.94],[-.78,.78],[-.76,.30]]);
const highBase={noseLen:4.95,noseTaper:.19,planTaper:[[0,1],[.18,1],[.40,.985],[.62,.95],[.82,.88],[1,.81]],noseDrop:.55,edge:1.06,edgeByHeight:[[0,.8],[.22,1],[.48,.96],[.74,.67],[1,.25]],corner:2.25,planBlend:.86,noseSection:[[0,.62],[.035,.77],[.10,.89],[.20,.97],[.37,1],[.56,.98],[.72,.94],[.86,.83],[.96,.66],[1,.47]],spine:[[0,.83],[.035,.44],[.10,.12],[.22,0],[.34,.13],[.46,.53],[.58,1.22],[.70,2.07],[.82,3.04],[.93,4.09],[1,4.92]],fascia:null,glassDepth:.025,bodyPaint:bodyPaint('#e1e3e4',[stripe(1.03,1.22,blue)]),hatch:r(-.57,.04,.57,.32,.10),frontBogie:4.45,frontMark:null};
const ktxPods=twinPod([[.29,.352],[.46,.328],[.66,.33],[.77,.355],[.81,.383],[.75,.43],[.63,.467],[.45,.464],[.31,.419]]);
const sanPods=twinPod([[.55,.34],[.76,.35],[.85,.56],[.70,.54],[.56,.46]]);
const sanZones=c=>[panel(.51,.97,.91,.66,c),panel(.56,.91,.73,.66,dark)];
const realProfiles={
 'k1000-cho':{...oldMetro,bodyPaint:bodyPaint(cream,[stripe(1.00,1.64,blue),stripe(2.91,3.39,blue)]),doorColors:null,frontMark:{rect:r(-.20,.28,.20,.36),text:'number',color:white},facePaint:{base:cream,zones:[band(0,.48,blue),band(.87,1.02,blue)]},gangway:oldGang,windows:dual(.34,.83,.55,.81,.035),led:r(-.22,.89,.22,.947,.009),lamps:[...pair(.72,.38,.16,.081,'round'),...red(.50,.38,.09,.043)],rib:false},
 'k1000-jung':{...oldMetro,facePaint:{base:silver,zones:magnetFront},gangway:null,windows:[r(-.84,.55,-.40,.83,.015),r(-.36,.55,.36,.83,.015),r(.40,.55,.84,.83,.015)],led:r(-.29,.88,.29,.947,.010),lamps:pair(.72,.34,.29,.075),pods:slitPods(.72,.34),rib:true},
 'k1000-sin':{...oldMetro,noseLen:1.25,edge:.13,corner:4.4,noseTaper:.026,planTaper:[[0,1],[.65,.997],[1,.974]],spine:[[0,.16],[.11,.025],[.36,0],[.71,.015],[.85,.08],[.96,.26],[1,.47]],facePaint:{base:silver,zones:blueFrame},windows:[r(-.84,.55,.44,.84,.023),r(.48,.55,.83,.84,.023)],led:r(-.23,.886,.34,.945,.009),lamps:pair(.72,.34,.27,.073),pods:slitPods(.72,.34),rib:true},
 'k3110-flat':{...oldMetro,facePaint:{base:silver,zones:blueFrame},windows:dual(.025,.83,.55,.84,.033),led:r(-.37,.88,.37,.946,.012),lamps:pair(.72,.34,.29,.085),pods:slitPods(.72,.34),rib:true},
 'k3110-round':{...curvedMetro,facePaint:{base:silver,zones:[panel(.17,.48,.89,.92,redPaint),panel(.48,.55,.92,.91,blue),zone(dark,[[-.84,.55],[.84,.55],[.83,.81],[.62,.94],[-.62,.94],[-.83,.81]])]},windows:broad(.565,.84,.79,.096),led:r(-.32,.875,.32,.925,.025),pods:twinPod([[.49,.353],[.54,.298],[.69,.283],[.86,.30],[.89,.35],[.84,.40],[.69,.416],[.54,.404]]),lamps:twoRound(.69,.35),rib:true},
 'k3110-snake':{...curvedMetro,noseLen:1.43,edge:.32,corner:2.9,facePaint:{base:silver,zones:[zone(redPaint,[[-.89,.53],[-.85,.40],[-.72,.31],[-.40,.265],[0,.25],[.40,.265],[.72,.31],[.85,.40],[.89,.53],[.83,.70],[-.83,.70]]),zone(blue,[[-.82,.58],[-.77,.45],[-.61,.36],[-.34,.31],[0,.30],[.34,.31],[.61,.36],[.77,.45],[.82,.58],[.81,.78],[-.81,.78]]),zone(dark,[[-.80,.52],[-.72,.43],[-.55,.39],[-.30,.365],[0,.355],[.30,.365],[.55,.39],[.72,.43],[.80,.52],[.85,.75],[.70,.88],[.56,.95],[-.56,.95],[-.70,.88],[-.85,.75]])]},windows:[{poly:[[-.73,.60],[-.67,.50],[-.43,.442],[0,.421],[.43,.442],[.67,.50],[.73,.60],[.76,.79],[.65,.84],[-.65,.84],[-.76,.79]],rad:.055}],led:r(-.38,.866,.38,.93,.023),pods:twinPod([[.70,.27],[.88,.28],[.91,.48],[.75,.49]]),lamps:[...pair(.80,.33,.13,.073,'round'),...red(.805,.437,.106,.050)],rib:true,frontMark:{rect:r(-.23,.265,.23,.318),text:'KORAIL',color:white}},
 'k3110-snout':{...curvedMetro,noseLen:1.85,noseTaper:.10,planTaper:[[0,1],[.35,.997],[.65,.97],[1,.90]],edge:.42,corner:2.05,spine:[[0,.36],[.09,.18],[.22,.025],[.32,0],[.43,.10],[.54,.31],[.72,.52],[.88,.73],[1,1.52]],facePaint:{base:'#2561a7',zones:[zone(dark,[[-.72,.84],[-.67,.98],[.67,.98],[.72,.84]]),newMask,band(.0,.17,'#24292e'),panel(.478,.512,.76,.77,pink),zone('#62666b',[[.54,.215],[.79,.215],[.82,.466],[.57,.478]]),zone('#62666b',[[-.79,.215],[-.54,.215],[-.57,.478],[-.82,.466]])]},windows:broad(.54,.835,.73,.054),led:r(-.43,.865,.43,.93,.024),pods:twinPod([[.55,.215],[.77,.215],[.81,.46],[.58,.47]]),lamps:[...pair(.679,.393,.16,.080,'round'),...red(.665,.285,.13,.065)],doorColors:[{t:1.01,c:'#194d94'}],bodyPaint:bodyPaint('#e5e7e8',[stripe(1.14,1.23,'#2d5b9e')]),sideCheek:{c:'#2561a7',distance:[[0,.58],[.22,.93],[.54,1.25],[.80,1.33],[1,.8]]},frontMark:{rect:r(-.30,.30,.30,.42),text:'KORAIL',color:white},grilles:[r(-.83,.10,-.47,.174,.018),r(.47,.10,.83,.174,.018)],rib:false,hatch:r(-.40,.025,.40,.193,.035)},
 'k3110-cube':{...oldMetro,noseLen:1.30,noseTaper:.035,planTaper:[[0,1],[.6,.998],[1,.965]],edge:.14,corner:6.5,noseSection:[[0,.66],[.05,.74],[.16,.91],[.25,.99],[.79,1],[.88,.97],[.95,.84],[1,.61]],spine:[[0,.30],[.08,.145],[.22,.03],[.39,0],[.62,.075],[.84,.12],[.95,.25],[1,.42]],facePaint:{base:white,zones:[zone('#2362a5',[[-1.1,.36],[-.94,.27],[-.63,.30],[-.50,.43],[-.49,.94],[-.82,.99],[-1.1,.84]]),zone('#2362a5',[[.68,.44],[.81,.32],[.89,.35],[.94,.83],[.67,.95],[.55,.90]]),zone(dark,[[-.59,.25],[.59,.25],[.75,.39],[.72,.82],[.58,.94],[-.58,.94],[-.72,.82],[-.75,.39]]),panel(.47,.493,.66,.68,pink)]},windows:[{poly:[[-.64,.52],[.64,.52],[.66,.82],[.57,.86],[-.57,.86],[-.66,.82]],rad:.025}],led:r(-.43,.875,.43,.929,.009),lamps:pair(.58,.302,.205,.044),pods:[],doorColors:[{t:1.01,c:'#235a9c'}],bodyPaint:bodyPaint('#e4e7e9'),frontMark:{rect:r(-.91,.45,-.75,.57,.008),text:'short',color:white},secondMark:{rect:r(-.22,.315,.22,.375,.01),text:'number',color:white},sideCheek:{c:white,distance:[[0,.5],[.25,1.10],[.80,1.10],[1,.55]]},hatch:{poly:[[-.53,.016],[.53,.016],[.48,.17],[.36,.22],[-.36,.22],[-.48,.17]],rad:.030},rib:false},
 's1000-cho':{...oldMetro,bodyPaint:bodyPaint(cream,[stripe(1.98,3.06,'#b62229')]),doorColors:null,facePaint:{base:cream,zones:[band(.49,.86,'#b62229')]},gangway:oldGang,windows:dual(.34,.83,.55,.81,.035),led:r(-.28,.89,.28,.948,.01),lamps:[...pair(.72,.345,.185,.089,'round'),...red(.49,.345,.083,.042)],frontMark:{rect:r(-.19,.28,.19,.35),text:'number',color:'#33383b'},rib:false},
 's1000-gaej':{...oldMetro,noseLen:1.28,edge:.14,corner:4.5,spine:[[0,.18],[.12,.03],[.34,0],[.70,.025],[.88,.12],[1,.44]],facePaint:{base:cream,zones:[band(.18,.34,'#ce2933'),band(.48,.51,'#50a89f'),panel(.55,.95,.90,.70,'#c52b36'),band(.55,.83,cream)]},windows:[r(-.84,.55,.41,.83,.025),r(.47,.55,.84,.83,.025)],led:r(-.24,.88,.36,.94,.01),lamps:pair(.73,.265,.27,.065),pods:slitPods(.73,.265),bodyPaint:bodyPaint(cream,[stripe(1.2,1.65,'#c52b36'),stripe(2.57,2.66,'#50a89f')]),doorColors:null,frontMark:{rect:r(-.31,.37,.31,.45),text:'서울교통공사',color:'#3d4549'},rib:false},
 's1000-vvvf':{...oldMetro,noseLen:1.28,edge:.20,corner:3.9,noseTaper:.03,planTaper:[[0,1],[.7,.99],[1,.97]],spine:[[0,.24],[.13,.04],[.32,0],[.70,.025],[.87,.15],[1,.58]],facePaint:{base:silver,zones:[band(.17,.35,'#b92230'),band(.47,.51,'#389f9a'),panel(.55,.96,.89,.68,'#b92230'),band(.55,.83,silver)]},windows:[r(-.84,.55,.41,.83,.026),r(.47,.55,.84,.83,.026)],led:r(-.24,.88,.36,.945,.013),lamps:pair(.72,.272,.27,.07),pods:slitPods(.72,.272),bodyPaint:bodyPaint(silver,[stripe(1.23,1.57,'#bc2936'),stripe(2.61,2.68,'#389f9a')]),doorColors:null,frontMark:{rect:r(-.31,.37,.31,.445),text:'서울교통공사',color:'#383f45'},rib:true},
 'ktx-1':{...highBase,noseLen:5.08,spine:[[0,.87],[.035,.50],[.10,.13],[.22,0],[.35,.14],[.46,.50],[.60,1.30],[.72,2.28],[.84,3.26],[.94,4.27],[1,5.05]],facePaint:{base:'#dce0e3',zones:[zone(blue,[[-.98,.63],[-.59,.59],[0,.42],[.59,.59],[.98,.63],[.82,.72],[-.82,.72]]),panel(.675,.964,.78,.55,dark)]},windows:dual(.016,.65,.695,.882,.026),wind:null,pods:ktxPods,lamps:[...pair(.56,.39,.16,.067,'round'),...red(.407,.394,.118,.055)],hatch:r(-.54,.035,.54,.31,.10),sideCheek:{c:blue,distance:[[0,0],[.60,0],[.63,1.4],[.71,1.75],[.74,0],[1,0]]},frontMark:{rect:r(-.22,.31,.22,.37),text:'KTX',color:'#1e4a89'}},
 'ktx-sancheon':{...highBase,facePaint:{base:'#e0e2e4',zones:sanZones(blue)},windows:[{poly:[[-.60,.58],[.60,.58],[.65,.84],[-.65,.84]],rad:.046}],pods:sanPods,lamps:[...pair(.693,.417,.14,.079,'round'),...red(.755,.51,.087,.049),...pair(0,.906,.115,.04,'round').slice(0,1)],hatch:r(-.61,.045,.61,.335,.11),sideCheek:{c:blue,distance:[[0,0],[.51,0],[.56,1.3],[.82,2.0],[.97,2.2],[1,.8]]},frontMark:{rect:r(-.26,.36,.26,.415),text:'KTX',color:'#1b4a87'}},
 'srt':{...highBase,noseLen:5.12,spine:[[0,.86],[.04,.43],[.11,.12],[.22,0],[.35,.13],[.47,.57],[.59,1.27],[.72,2.24],[.84,3.23],[.93,4.12],[1,5.09]],facePaint:{base:'#e5e3e2',zones:sanZones('#843451')},windows:[{poly:[[-.60,.58],[.60,.58],[.65,.84],[-.65,.84]],rad:.046}],pods:sanPods,lamps:[...pair(.693,.417,.14,.079,'round'),...red(.755,.51,.087,.049),lens(0,.906,.115,.04,'round')],hatch:r(-.61,.045,.61,.335,.11),bodyPaint:bodyPaint('#e5e3e2',[stripe(1.04,1.25,'#843451')]),sideCheek:{c:'#843451',distance:[[0,0],[.51,0],[.56,1.3],[.82,2.0],[.97,2.2],[1,.8]]},frontMark:{rect:r(-.24,.36,.24,.435),text:'SR',color:'#843451'}},
};
/* R14: only Cube and the high-speed power cars change.
 * Power-car coordinates are metres behind the nose, and normalized shell height.
 * All cab windows, engine-room screens and crew doors are cut in the shell.
 */
const cubeR14={
  noseSection:[[0,.70],[.055,.79],[.17,.94],[.27,.995],[.78,1],[.88,.975],[.95,.87],[1,.65]],
  spine:[[0,.26],[.08,.12],[.23,.035],[.39,0],[.62,.065],[.84,.115],[.95,.24],[1,.42]],
  facePaint:{base:white,zones:[
    zone('#215b99',[[-1.03,.35],[-.88,.235],[-.68,.25],[-.55,.37],[-.48,.94],[-.79,.975],[-.99,.85]]),
    zone('#215b99',[[.54,.28],[.78,.235],[.90,.32],[.97,.83],[.74,.975],[.53,.91]]),
    zone('#242b31',[[-.68,.25],[.68,.25],[.80,.34],[.79,.80],[.70,.905],[.57,.945],[-.57,.945],[-.70,.905],[-.79,.80],[-.80,.34]]),
    panel(.445,.470,.75,.76,'#d64a65'),
  ]},
  windows:[{poly:[[-.71,.505],[.71,.505],[.73,.817],[.66,.853],[-.66,.853],[-.73,.817]],rad:.027}],
  led:r(-.52,.875,.52,.930,.015),
  lamps:[...pair(.67,.352,.098,.042,'rect'),...pair(.67,.294,.098,.036,'rect').map(l=>({...l,tail:true}))],
  hatch:{poly:[[-.65,.018],[.65,.018],[.66,.11],[.60,.192],[.46,.218],[-.46,.218],[-.60,.192],[-.66,.11]],rad:.027},
  frontMark:{rect:r(-.91,.50,-.765,.61,.008),text:'short',color:white},
  secondMark:{rect:r(-.35,.307,.35,.402,.012),text:'number',color:white},
  thirdMark:{rect:r(-.67,.401,-.35,.435,.003),text:'KORAIL',color:white},
  doorColors:[{t:.35,c:'#c4c8ca'},{t:.372,c:'#d74a58'},{t:1.01,c:'#2763a4'}],
  sideCheek:{c:white,distance:[[0,.55],[.25,1.14],[.80,1.14],[1,.55]]},
};
const glassMaskKtx=[[4.93,.645],[3.75,.645],[2.62,.676],[3.55,.785],[4.83,.803]];
const glassMaskSan=[[4.99,.663],[4.15,.638],[3.25,.599],[2.55,.598],[2.93,.677],[3.65,.764],[4.89,.805]];
const ktxCabGlass=[[[4.79,.675],[3.83,.675],[3.71,.766],[4.79,.778]],[[3.60,.675],[2.99,.690],[3.56,.757]]];
const sanCabGlass=[[[4.79,.687],[4.02,.666],[3.97,.754],[4.73,.778]],[[3.83,.658],[2.99,.626],[3.40,.708],[3.82,.747]]];
const powerCommon={door:[5.72,.68,.09,.79],roofVent:[7.00,19.20,.829,.957],bodyVent:[7.00,20.35,.355,.657],pantographRear:2.75,glassMask:glassMaskSan,glass:sanCabGlass,
  access:[[[1.40,.235],[2.02,.235],[2.06,.37],[1.48,.38]],[[2.05,.415],[3.22,.415],[3.23,.57],[2.11,.54]],[[3.55,.34],[4.04,.34],[4.04,.415],[3.55,.415]]],
  logo:{d:3.92,t:.485,w:2.08,h:.12},skirt:'#a1a6ab',
};
const powerKtx={...powerCommon,door:[5.75,.65,.08,.815],roofVent:[6.63,19.02,.86,.965],bodyVent:[6.80,20.65,.33,.657],glassMask:glassMaskKtx,glass:ktxCabGlass,pantographRear:2.8,logo:{d:4.69,t:.475,w:1.75,h:.135},skirt:'#969da2',
  paint:[zone('#3866ad',[[0,.61],[2.65,.645],[4.65,.713],[5.85,.796],[22.8,.796],[22.8,.825],[5.85,.825],[4.65,.748],[2.65,.68],[0,.65]])],
  roofColor:'#999fa4',logoText:'KTX',logoSub:'한국고속철도',
};
const powerSan={...powerCommon,paint:[
    zone('#2d58aa',[[0,.535],[2.35,.565],[3.75,.64],[5.50,.675],[6.24,.675],[6.42,.705],[6.44,1.01],[0,1.01]]),
    zone('#2d58aa',[[18.2,.68],[18.65,.67],[20.0,.35],[23.0,.35],[23.0,1.01],[18.2,1.01]]),
  ],roofColor:'#a6acb0',logoText:'KTX 산천',logoSub:'SANCHEON',skirt:'#a6abb0'};
const powerSrt={...powerCommon,paint:[
    zone('#64334b',[[0,.55],[2.55,.70],[5.0,.84],[7.0,.88],[22.9,.88],[22.9,1.01],[0,1.01]]),
    zone('#64334b',[[0,.37],[2.3,.52],[4.9,.65],[7.15,.728],[22.9,.728],[22.9,.757],[7.15,.757],[4.9,.682],[2.3,.55],[0,.392]]),
    zone('#64334b',[[0,.417],[2.3,.568],[4.9,.701],[7.15,.772],[22.9,.772],[22.9,.779],[7.15,.779],[4.9,.71],[2.3,.577],[0,.426]]),
  ],roofColor:'#64334b',logoText:'SRT',logoSub:null,skirt:'#9da3a7'};
const detailProfiles={'k3110-cube':cubeR14,'ktx-1':{powerCab:powerKtx},'ktx-sancheon':{powerCab:powerSan,facePaint:{base:'#e0e2e4',zones:[...sanZones(blue),band(.941,1.02,'#2d58aa')]}},'srt':{powerCab:powerSrt,facePaint:{base:'#e5e3e2',zones:[...sanZones('#64334b'),band(.941,1.02,'#64334b')]}}};
export const profileFor=id=>PROFILES[id]&&({...PROFILES[id],...refinement[id],...photoProfiles[id],...planProfiles[id],...realProfiles[id],...detailProfiles[id]});


