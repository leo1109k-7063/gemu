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
export const profileFor=id=>PROFILES[id]&&({...PROFILES[id],...refinement[id],...photoProfiles[id]});


