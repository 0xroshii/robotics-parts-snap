// All drawings use the same 960 by 630 bench. Footprints are centered on their hit areas.
export const PCB_HOTSPOTS = [
  'resistor', 'smd_resistor', 'ceramic_capacitor', 'electrolytic_capacitor',
  'inductor', 'diode', 'led', 'potentiometer', 'crystal_oscillator', 'fuse',
  'tactile_switch', 'dip_switch', 'mosfet', 'voltage_regulator', 'op_amp',
  'optocoupler', 'ic_qfp', 'flash_eeprom', 'usb_c_port', 'barrel_jack',
  'jst_connector', 'pin_header', 'screw_terminal', 'wifi_ble_module'
];
export const ROVER_HOTSPOTS = [
  'lipo_battery', 'bms_board', 'xt60_connector', 'toggle_switch', 'buck_converter',
  'microprocessor_sbc', 'motor_driver', 'ultrasonic_sensor', 'lidar', 'imu_sensor',
  'rotary_encoder', 'limit_switch', 'camera_module', 'gps_module', 'servo_motor',
  'bldc_motor', 'dc_gear_motor', 'esc', 'cooling_fan', 'piezo_buzzer',
  'mecanum_wheel', 'robot_gripper', 'aluminum_extrusion', 'heatsink'
];

const repeat = (n, draw) => Array.from({length:n}, (_,i) => draw(i)).join('');
const rect = (x,y,w,h,r,fill,stroke='none',sw=1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const circle = (x,y,r,fill,stroke='none',sw=1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const path = (d,stroke,sw=1,fill='none') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const at = (x,y,art,angle=0) => `<g transform="translate(${x} ${y}) rotate(${angle})">${art}</g>`;
const silk = (x,y,label,size=13,color='#c5e5df') =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="middle" font-family="Consolas,monospace" font-weight="bold">${label}</text>`;
const silver='url(#metal)', steel='url(#steel)', black='url(#resin)', gold='url(#gold)',
  copper='url(#copper)', dark='#060d14', mask='url(#mask)', blue='url(#blue)';
function materials() {
  const gradient = (name,colors,x=1,y=0) =>
    `<linearGradient id="${name}" x2="${x}" y2="${y}">${colors.map((c,i) =>
      `<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  return `<defs>
    ${gradient('mask',['#0e3a46','#10505a','#0a3541','#082330'],.85,1)}
    ${gradient('metal',['#647781','#cedbe2','#fff','#c3d0d7','#82929f','#edf6f7'],.87,.32)}
    ${gradient('steel',['#536574','#e3eef2','#9caeb9','#5e717d','#34414f'],0,1)}
    ${gradient('resin',['#55606a','#303a44','#18232d','#0c141e'],.48,1)}
    ${gradient('gold',['#996426','#ffd46d','#fff2aa','#dea348','#98531b'],.35,1)}
    ${gradient('copper',['#82320f','#fc8a34','#ffdb87','#e57325','#85290e'],.85,.5)}
    ${gradient('blue',['#54cfff','#1e92d4','#1266ac','#103964'],.25,1)}
    ${gradient('tan',['#bb7837','#ffedbb','#e7b878','#985321'],0,1)}
    ${gradient('red',['#f96143','#c42f27','#77151f'],.3,1)}
    ${gradient('lens',['#07172d','#227699','#081728','#06091c','#573777'],.6,1)}
    <radialGradient id="light"><stop stop-color="#dcff99"/><stop offset=".28" stop-color="#9eff68" stop-opacity=".8"/><stop offset="1" stop-color="#33fa75" stop-opacity="0"/></radialGradient>
    <pattern id="weave" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0H5M0 0V5" stroke="#baffee" stroke-opacity=".055"/></pattern>
    <pattern id="mesh" width="5" height="5" patternUnits="userSpaceOnUse">${circle(2,2,1.5,'#050a12')}</pattern>
  </defs>`;
}

const screw = (x,y,r=7) => at(x,y,circle(0,1,r+2,dark)+circle(0,0,r,silver)+
  path(`M-${r*.6} 0H${r*.6}M0 -${r*.6}V${r*.6}`,'#34414a',r*.29),30);
const via = (x,y,r=3) => circle(x,y,r,'#071a22','#c58f49',r*.55);
const pad = (x,y) => circle(x,y,9,gold)+circle(x,y,6,steel);
const pin = (x,y) => rect(x-7,y-7,14,14,2,dark,'#47505a')+rect(x-4,y-5,8,9,1,gold)+rect(x-3,y-5,5,4,0,'#fff2af');
const chip = (w,h,legs,label,color=black) =>
  repeat(2,i=>at(0,0,repeat(legs,j=>at((j-(legs-1)/2)*w/(legs+.2),-h/2,
    rect(-4,-12,8,16,1,steel)+rect(-4,-12,8,3,1,'#e9f1ef'))),180*i))+
  rect(-w/2,-h/2,w,h,4,color,'#070f16',2)+path(`M${2-w/2} ${h/2-4}v${7-h}h${w-5}`,'#ffffff40',2)+
  circle(7-w/2,7-h/2,3,'#0a1019','#808991')+silk(0,5,label,Math.min(12,w/5),'#c3c9cc');
const can = (r) => circle(0,4,r+2,'#070e1a')+circle(0,0,r,black,'#66727d',2)+
  path(`M${r*.78} -${r*.54}a${r*.94} ${r*.94} 0 0 1 0 ${r*1.08}`,'#e0d9b7',r*.18)+
  circle(0,-4,r*.73,silver,'#0a141b',3)+repeat(3,i=>at(0,-4,path(`M0 0v-${r*.63}`,'#657683',2),i*120));

function toroid(r) {
  return circle(0,2,r*.75,'none','#202b34',r*.54)+repeat(24,i=>at(0,0,
    path(`M-3 -${r*.49}Q-11 -${r*.87} 1 -${r}`,'#4f210e',r*.17)+
    path(`M-3 -${r*.49}Q-11 -${r*.87} 1 -${r}`,copper,r*.133),i*15));
}

function pcbBase() {
  const shape='M58 24H899Q923 24 923 48V193L907 209V417L923 433V578Q923 602 899 602H58Q34 602 34 578V52Q34 24 58 24Z';
  const routes = repeat(4,i=>at(472,294, repeat(12,j=>{
    const x=-56+j*10, tilt=(j<6?-1:1)*(60-Math.min(j,11-j)*7);
    const y=-112-(j%6)*8;
    return path(`M${x} -65V${y}l${tilt} -${Math.abs(tilt)}v-36`,j%4===0?'#b68b46':'#268083',2.6)+
      via(x+tilt,y-Math.abs(tilt)-36);
  }),i*90));
  const ground = repeat(6,i=>at(0,i*6,path('M59 110H174L232 168H289L329 128H394M104 451H265L297 419H361M541 438H730L810 358H884',i%3?'#207079':'#b39858',2)));
  const holes = [[69,59],[886,59],[69,566],[886,566]].map(([x,y])=>
    circle(x,y,24,'#08252c','#bbded9',1.5)+circle(x,y,20,gold)+circle(x,y,13,'#061622','#865726',2)+
    repeat(8,j=>at(x,y,circle(0,17,1.6,'#57380c'),j*45))).join('');
  return at(0,8,path(shape,'#052128',4,'#04161b'))+path(shape,'#4b9287',4,mask)+
    path(shape,'#9cdbbe',1,'url(#weave)')+
    path('M49 92V532H121L192 461V340L147 295V159L91 92ZM670 135H893V191L876 210V330H698L654 286Z','#3f817a',2,'#13606066')+
    routes+ground+repeat(3,i=>at(i*7,0,path('M106 545V470L159 417V277L111 229V153H198L253 98H321M690 81V158L759 227V360L704 415V577','#b58b49',2.7)))+
    repeat(28,i=>via(188+i*23,586,3.3))+repeat(16,i=>via(893,188+i*18))+
    repeat(11,i=>via(48,137+i*36))+holes+
    silk(494,170,'RPS  /  CTRL-01',19)+silk(818,578,'REV 1.0',13)+
    path('M414 181h116m-128 0h4m132 0h4','#8fe0d4',2)+
    repeat(5,i=>rect(805+i*12,480,7,19,2,gold))+
    repeat(4,i=>at(389+i*17,432,rect(-5,-10,10,20,1,silver)+rect(-5,-6,10,12,1,'#bb9466')));
}

function qfp() {
  return repeat(4,i=>at(0,0,repeat(12,j=>at(-55+j*10,-61,
    rect(-3,-22,6,25,1,steel,'#17232c')+rect(-3,-21,6,6,1,silver)+rect(-3,-10,6,5,1,'#e5eff2'))),i*90))+
    rect(-63,-63,126,126,6,black,dark,3)+rect(-59,-59,118,118,4,'none','#727f88')+
    circle(-47,-47,6,'#0c151b','#839098')+silk(0,-5,'RPS32',23,'#d9e1e6')+
    silk(0,15,'F 4 0 5',12,'#9cadb6')+silk(0,37,'A7   2431',10,'#94a2ae');
}

function pcbParts() {
  // id, reference, center x/y, hit width/height, local artwork
  return [
    ['resistor','R1',171,77,147,83,pad(-60,0)+pad(60,0)+path('M-60 0H60','#d8e0dc',6)+
      path('M-44 0Q-44 -21 -28 -16Q0 -10 28 -16Q44 -21 44 0T28 16Q0 10 -28 16Q-44 21 -44 0Z','#a57433',1,'url(#tan)')+
      ['#7f341b','#242122','#d33221',gold].map((c,i)=>rect(-31+i*19,-(i===0||i===3?16:14),7,i===0||i===3?32:28,1,c)).join('')],
    ['smd_resistor','R2',292,76,86,78,rect(-31,-15,62,30,3,silver)+rect(-21,-16,42,32,2,black)+silk(0,5,'103',16)],
    ['ceramic_capacitor','C1',369,157,82,90,path('M-13 26V0H13V26',silver,5)+
      circle(0,-6,27,'url(#tan)','#dd8d37',3)+path('M-20 -13Q-14 -29 4 -27','#ffefb4',3)+silk(0,0,'104',14,'#6c3515')],
    ['electrolytic_capacitor','C2',209,238,112,122,can(47)+silk(39,4,'-',16,'#27353e')],
    ['inductor','L1',320,267,106,122,toroid(43)],
    ['diode','D1',219,146,124,54,pad(-50,0)+pad(50,0)+path('M-51 0H51',silver,5)+rect(-31,-12,62,24,6,black)+rect(13,-12,8,24,0,silver)],
    ['led','D2',649,163,87,78,rect(-29,-16,58,32,3,silver)+rect(-20,-18,40,36,4,'#e5f4d6')+
      circle(0,0,51,'url(#light)')+circle(0,0,12,'#dbff83','#96ff50',3)+circle(-3,-3,6,'#fff')],
    ['potentiometer','RV1',566,517,111,119,rect(-41,-40,82,80,6,blue,'#73cafa',2)+circle(0,-3,32,'#124275')+
      circle(0,-6,28,'#e9e9db','#fff',2)+at(0,-6,path('M-19 0H19M0 -15V15','#56626c',7),-23)+silk(0,36,'502',11)],
    ['crystal_oscillator','Y1',641,255,120,91,rect(-52,-25,104,50,25,steel,dark,2)+rect(-48,-24,96,43,22,silver,'#eef6fc',2)+silk(0,1,'16.000',15,'#44515b')],
    ['fuse','F1',94,149,116,65,rect(-48,-13,96,26,7,'#a5d8dc63','#a0d8dc',2)+
      path('M-31 0h16l6 -5l13 10l9 -5h18','#ffe398',3)+repeat(2,i=>rect(i*76-48,-17,20,34,3,steel))+path('M-26 -8H26','#fff',2)],
    ['tactile_switch','SW1',842,419,100,104,rect(-37,-36,74,72,6,black)+rect(-34,-34,68,65,4,silver)+
      repeat(4,i=>at(0,-1,circle(25,23,5,dark),90*i))+circle(0,1,24,dark)+circle(0,-4,21,'url(#red)','#ff8c70',2)],
    ['dip_switch','SW2',816,292,158,122,rect(-69,-49,138,96,5,'url(#red)','#ff8a72',2)+
      repeat(6,i=>at(-53+i*21,0,rect(-8,-27,16,54,2,'#751d1b')+rect(-7,i%3?-25:3,14,22,2,'#fffbeb')+silk(0,41,i+1,12)))+silk(-50,-33,'ON',11)],
    ['mosfet','Q1',206,385,106,152,rect(-35,-69,70,61,5,silver)+circle(0,-47,12,'#082531','#526472',3)+
      repeat(3,i=>rect(-25+i*21,12,8,44,1,steel))+rect(-39,-24,78,60,4,black,dark,2)+silk(0,10,'IRF540',14)],
    ['voltage_regulator','U2',319,387,100,107,rect(-27,-43,54,33,2,silver)+repeat(3,i=>rect(-29+i*24,10,10,25,1,steel))+
      rect(-39,-24,78,48,3,black,dark,2)+silk(0,4,'1117',15)],
    ['op_amp','U3',431,519,121,107,chip(86,48,4,'LM358')],
    ['optocoupler','U4',298,522,107,106,chip(74,49,2,'817')+path('M-27 14h54','#828c93',2)],
    ['ic_qfp','U1',472,295,187,200,qfp()],
    ['flash_eeprom','U5',644,361,123,111,chip(94,55,4,'25Q64')+silk(0,20,'W17',10,'#a4acb2')],
    ['usb_c_port','J1',80,254,133,118,rect(-59,-44,117,83,11,steel,dark,2)+rect(-58,-44,107,74,8,silver)+
      rect(-59,-31,32,54,16,'#0c1621','#f4fbff',4)+rect(-46,-23,6,38,2,'#8297a4')+
      repeat(8,i=>rect(-47,-21+i*4.5,3,2,0,gold))+repeat(2,i=>rect(-5,-29+i*39,31,10,2,'#425460'))],
    ['barrel_jack','J2',82,388,133,126,rect(-57,-43,117,85,6,black,'#55616a',2)+rect(-60,-46,25,91,4,black)+
      circle(-29,-3,36,steel)+circle(-29,-3,29,dark)+circle(-29,-3,10,silver)+path('M15 -31H48V29H15','#53606e',2)],
    ['jst_connector','J3',707,515,142,109,rect(-61,-39,122,76,5,'#f6f4e8','#aaa998',2)+
      rect(-53,-30,106,55,3,'#938f7f')+rect(-49,-26,98,48,2,'#dad6c4')+repeat(5,i=>rect(-43+i*20,-13,6,27,1,gold))+rect(-26,-40,52,12,1,'#fff')],
    ['pin_header','J4',523,76,310,86,rect(-149,-29,298,54,4,black,dark,2)+repeat(24,i=>pin(-132+i%12*24,i<12?-14:10))],
    ['screw_terminal','J5',167,524,145,120,rect(-66,-46,132,91,4,blue,'#67bdeb',2)+repeat(3,i=>at(-44+i*44,-15,
      rect(-21,-28,42,77,3,'none','#0d5690')+circle(0,0,18,'#08345a')+circle(0,-1,14,silver)+at(0,-1,path('M-11 0H11','#444e51',5),-35)+
      rect(-14,26,28,19,2,dark)+rect(-9,30,18,8,0,gold)))],
    ['wifi_ble_module','U6',787,130,186,196,rect(-77,-83,154,163,3,'#0b2027','#71928c',2)+
      repeat(2,i=>repeat(11,j=>rect(-81+i*152,-40+j*11,10,6,1,gold)))+
      path('M-63 -38V-72H-43V-50H-24V-72H-5V-50H14V-72H33V-50H52V-72H65',gold,5)+
      rect(-67,-36,134,109,7,steel)+rect(-65,-36,130,103,6,silver,'#fff',1.5)+
      repeat(4,i=>circle(-52+i%2*104,-23+Math.floor(i/2)*77,3,'#6c818b'))+
      silk(0,10,'ESP-32',20,'#45555f')+silk(0,30,'WROOM',13,'#62727c')]
  ];
}

const rail = (x,y,length) => at(x,y,rect(-length/2,-16,length,32,2,steel,dark,2)+
  rect(-length/2,-6,length,12,1,'#182a38')+rect(-length/2,-4,length,3,0,'#02080d')+
  path(`M-${length/2} -10h${length}M-${length/2} 9h${length}`,'#dae8ed',2)+
  repeat(2,i=>screw((i-.5)*(length-30),0,8)));
const wheel = (x,y,hand) => at(x,y,
  rect(-93,-48,186,101,36,dark,'#384552',3)+
  repeat(2,i=>at(0,i*86-43,rect(-79,-8,158,16,7,steel)+rect(-66,-4,132,9,3,gold)))+
  repeat(7,i=>at((i-3)*24,0,
    rect(-13,-47,26,94,13,black,'#040b0e',3)+rect(-9,-35,5,66,3,'#ffffff27')+
    repeat(3,j=>path(`M-11 ${j*17-17}h22`,'#0d1722',2))+
    repeat(2,j=>rect(-7,j*84-47,14,9,3,silver)),hand*25))+
  rect(-33,47,66,11,4,steel)+screw(0,51));
const wire = (d,color,w=7) => path(d,'#02060a',w+4)+path(d,color,w)+path(d,'#ffffff38',1.5);
const moduleBoard = (w,h,color) => rect(-w/2,-h/2+4,w,h,6,dark)+rect(-w/2,-h/2,w,h,6,color,'#96c9c899',2)+
  repeat(4,i=>via((i%2-.5)*(w-15),(Math.floor(i/2)-.5)*(h-15),3));
const fins = (w,h,n) => rect(-w/2,-h/2,w,h,2,dark)+repeat(n,i=>rect(2-w/2+i*w/n,-h/2,w/n*.66,h,1,silver));
const lens = r=>circle(0,1,r+4,black,'#13202a',3)+circle(0,-1,r,'#101e29','#748a96',2)+
  circle(0,-1,r*.78,'url(#lens)','#03080d',3)+circle(-r*.23,-r*.27,r*.16,'#e3ffffaa')+circle(r*.27,r*.15,r*.09,'#b09bff');
function chassis() {
  return rect(92,129,731,373,33,black,'#080e17',6)+
    rect(107,146,700,332,17,'#223845','#729399',2)+rect(108,146,698,332,16,'url(#weave)')+
    repeat(12,i=>repeat(6,j=>circle(137+i*58,177+j*53,5,'#101923','#4b626d',1.4)))+
    repeat(2,i=>at(0,i*330,rail(456,151,716)))+
    rect(796,252,59,102,7,steel,dark,3)+rect(804,258,40,90,4,black)+
    screw(832,267)+screw(832,339)+rect(789,136,88,37,5,steel,dark,3)+
    rect(39,373,110,71,10,steel,dark,3)+screw(100,431,5)+
    repeat(2,i=>at(0,i*363,rect(353,65,56,100,6,steel,dark,3)+
      rect(362,70,38,86,4,black)+screw(381,146)))+
    repeat(2,i=>at(0,i*470,rect(167,67,588,26,4,steel)+rect(156,75,606,8,3,black)))+
    repeat(4,i=>at(i%2?716:216,i<2?119:508,
      rect(-43,-32,86,64,7,steel,dark,2)+rect(-36,-26,72,52,5,black)+screw(-25,0)+screw(25,0)))+
    wire('M82 199C39 277 47 315 120 321M182 327C197 403 229 482 330 482S416 485 431 555','#d73a2d',10)+
    wire('M80 207C55 250 49 306 130 308M202 317C223 423 222 464 305 468S428 450 443 550','#161a24',9)+
    wire('M362 73C427 104 393 171 322 227L282 337','#f0aa2d')+
    wire('M370 60C450 92 399 193 341 229L303 353','#d6452e')+
    wire('M350 62C409 133 361 166 303 208L266 336','#248ad5')+
    wire('M163 397Q43 409 85 343L157 323','#111a21')+
    wire('M602 203C645 174 719 172 795 187L752 287M491 247C418 242 405 314 481 340','#eb9b38',5)+
    wire('M595 537C633 475 555 496 589 452L670 385Q756 371 783 219','#56bcea',5)+
    at(761,278,rail(0,0,236),90)+
    rect(435,65,99,30,3,black)+silk(484,85,'RPS / 02',15,'#ddf1f7')+
    '<g class="wheel-links" data-linked="mecanum_wheel">'+wheel(738,76,-1)+wheel(218,552,-1)+wheel(738,552,1)+'</g>';
}

function roverParts() {
  const turret = circle(0,4,70,black,dark,3)+circle(0,0,65,'#0a1016','#8fa3b1',2)+
    circle(0,0,59,'#150b0e','#ff3520',6)+circle(0,0,57,black,'#ff9374',2)+
    circle(0,0,47,'#18212c','#495866',3)+
    `<g class="scan">${repeat(3,i=>at(0,0,screw(0,-39,4),i*120))}${path('M-32 0L26 -16L16 0L26 16Z','#e44532',3,'#b52c23')}
    ${path('M49 -12A51 51 0 0 1 49 12','#ff7359',5)}${circle(58,0,5,'#fff4a3')}</g>`;
  const claw = repeat(2,i=>`<g transform="scale(1 ${i?-1:1})">`+
    path('M-53 -5L-13 -69L28 -75L54 -52L42 -40L22 -56L-3 -51L-35 0Z','#07141d',4,silver)+
    path('M-34 -9L-5 -57L18 -60','#526572',5)+
    path('M-45 -10L-11 -63M-23 -6L6 -53','#273f50',12)+
    screw(-10,-63)+screw(7,-52)+at(42,-49,rect(-6,-8,17,25,3,black)+
    repeat(4,j=>rect(-6,j*6-7,10,2,0,'#8497a0')),-47)+'</g>')+
    rect(-65,-27,48,54,7,steel)+screw(-42,-15)+screw(-42,15);
  return [
    ['lipo_battery','BT1',164,264,149,179,rect(-66,-79,132,154,13,steel,dark,3)+
      rect(-65,-78,130,146,10,'url(#blue)','#69d5f3',2)+
      repeat(2,i=>rect(-65,-74+i*115,130,25,3,black))+rect(-53,-41,106,73,3,'#e4edf1')+
      path('M-45 15H-11L23 -27H-10Z','#ed7b32',1,'#ed7b32')+
      silk(7,-4,'11.1 V',18,'#0d263a')+silk(0,19,'2200 mAh',15,'#22303e')],
    ['bms_board','U7',164,407,114,111,moduleBoard(102,83,'#177955')+
      repeat(6,i=>at(-29+(i%3)*29,i<3?-16:14,rect(-10,-11,20,22,1,silver)+rect(-11,-7,22,14,1,black)))+
      repeat(4,i=>rect(-42+i*23,31,15,8,1,gold))],
    ['xt60_connector','J6',58,190,74,97,at(0,0,path('M-27 -34H14L28 -20V32H-27Z','#ffdb7a',2,'#ec9b12')+
      repeat(2,i=>circle(0,-15+i*32,13,'#9c5b0b','#ffed99',2)+circle(0,-15+i*32,8,dark,'#c99740',3)),17)],
    ['toggle_switch','SW3',59,411,85,113,rect(-33,-43,66,80,5,black)+
      path('M-26 0L-13 -24H13L26 0L13 24H-13Z','#798b96',2,silver)+circle(0,0,17,dark)+
      path('M0 0L13 -29',silver,14)+circle(13,-29,9,steel)],
    ['buck_converter','U8',322,235,156,117,moduleBoard(139,96,'#10568b')+at(-19,-3,toroid(31))+
      at(40,18,can(17))+at(40,-20,can(17))+rect(-62,-29,16,58,2,blue)+screw(-54,-15,5)+screw(-54,14,5)],
    ['microprocessor_sbc','A1',540,379,222,151,moduleBoard(216,139,'#168056')+
      repeat(14,i=>pin(-79+12*i,-52))+repeat(3,i=>rect(-111,-36+i*32,36,27,3,silver,'#526f6f'))+
      repeat(3,i=>rect(-61+i*55,48,37,21,3,silver))+
      repeat(8,i=>rect(-51+i*11,35,6,8,1,gold))],
    ['motor_driver','U9',285,378,119,142,moduleBoard(102,119,'#ac2c22')+at(0,-16,fins(62,49,8))+
      repeat(3,i=>rect(-45+31*i,20,29,31,1,blue)+screw(-31+i*31,35,9))+repeat(2,i=>at(i*73-36,6,can(10)))],
    ['ultrasonic_sensor','S1',773,290,99,147,moduleBoard(84,129,'#106ba3')+
      repeat(2,i=>at(0,i*63-31,circle(0,0,30,steel,dark,2)+circle(0,-2,26,silver)+circle(0,-2,21,'#465461')+circle(0,-2,21,'url(#mesh)')))],
    ['lidar','S2',496,225,156,161,turret],
    ['imu_sensor','S3',622,215,87,95,moduleBoard(72,74,'#2067b5')+at(0,0,chip(36,26,4,''))+
      path('M-25 21v-43m-4 6l4 -6l4 6M-25 26h43l-5 -4m5 4l-5 4','#efffff',2)],
    ['rotary_encoder','S4',582,78,93,113,circle(0,0,39,silver,dark,3)+repeat(20,i=>at(0,0,rect(-2,-36,4,12,1,dark),i*18))+
      circle(0,0,20,black)+screw(0,0,12)+rect(-20,22,40,17,2,black)],
    ['limit_switch','S5',860,166,134,91,rect(-46,-18,92,41,5,black,'#5e7785',2)+screw(-32,6)+screw(31,6)+
      rect(2,-28,16,11,2,'#f65432')+path('M-37 -18L46 -34',silver,6)+circle(46,-34,10,steel,dark,2)],
    ['camera_module','S6',776,417,104,103,moduleBoard(85,78,'#18785c')+lens(30)],
    ['gps_module','S7',382,388,89,105,moduleBoard(82,84,'#154d7c')+rect(-32,-34,64,64,6,'#c9a481')+
      rect(-29,-33,58,57,4,'#f6e8c9','#ffeeb9',2)+circle(5,-7,5,gold)+path('M-22 18h34l7 -7','#bf9761',2)],
    ['servo_motor','M1',686,309,70,105,rect(-30,-44,60,88,3,blue)+rect(-32,-33,64,65,4,'#0c4874')+
      at(0,-6,rect(-6,-35,12,70,5,'#fcf3dd')+repeat(2,i=>circle(0,i*56-28,3,dark))+circle(0,0,14,'#fff')+screw(0,0),31)],
    ['bldc_motor','M2',380,75,107,118,circle(0,0,49,steel,dark,2)+circle(0,0,44,dark)+
      repeat(12,i=>at(0,0,rect(-7,-40,14,24,5,copper)+path('M-6 -29H6M-6 -32H6','#943710',1.5),i*30))+
      repeat(6,i=>at(0,0,rect(-4,-44,8,36,2,black),i*60))+circle(0,0,22,'url(#red)')+screw(0,0,12)],
    ['dc_gear_motor','M3',543,553,148,106,rect(-65,-34,73,68,10,steel,dark,2)+
      rect(-70,-28,13,56,3,black)+rect(6,-39,53,78,6,gold,dark,2)+rect(58,-10,20,20,1,steel)+
      repeat(3,i=>rect(14+i*14,-36,3,72,0,'#835922'))+repeat(2,i=>rect(-55,-24+i*38,21,10,4,dark))],
    ['esc','U10',396,552,120,106,moduleBoard(100,78,'#152732')+repeat(6,i=>rect(-36+i%3*26,-29+Math.floor(i/3)*32,19,25,2,black,'#637586'))+
      repeat(3,i=>rect(-53,-25+i*19,13,11,2,gold))+rect(27,-35,10,70,2,'#df6b37')],
    ['cooling_fan','M4',598,373,89,87,rect(-39,-39,78,78,6,black,dark,2)+circle(0,0,35,'#07141b','#8b999d',2)+
      repeat(7,i=>at(0,0,path('M0 -5Q-22 -28 0 -32Q11 -33 17 -25Q2 -22 7 -4Z','#61717d',1,black),i*360/7))+
      circle(0,0,13,steel)+repeat(4,i=>at(0,0,screw(32,32,3),i*90))],
    ['piezo_buzzer','BZ1',691,413,77,92,circle(0,2,32,dark)+circle(0,-4,31,black,'#607183',2)+circle(0,-5,9,dark,'#626d77',2)+silk(0,19,'+',14)],
    ['mecanum_wheel','W1',218,76,201,124,wheel(0,0,1)],
    ['robot_gripper','M5',891,302,137,182,claw],
    ['aluminum_extrusion','F2',472,481,459,47,rail(0,0,443)],
    ['heatsink','HS1',502,374,68,79,fins(61,65,9)]
  ];
}


let boardSerial = 0;
export function renderBoard(containerEl, boardType, {
  onHotspotSelect, onHotspotHover, labelsMap = {}, mode = 'inspect'
} = {}) {
  const rover = boardType === 'rover';
  const parts = rover ? roverParts() : pcbParts();
  const prefix = `wb${++boardSerial}-`;
  const drawing = parts.map(([id,ref,x,y,w,h,art]) => {
    const tagY = h/2-8;
    return `<g class="hotspot" data-hotspot="${id}" tabindex="0" role="button" aria-label="${ref}" transform="translate(${x} ${y})">
      <rect class="hit" x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="9" fill="transparent"/>
      <g aria-hidden="true">${art}
        ${rover ? rect(-17,tagY-10,34,17,3,'#061a26de') : ''}
        ${silk(0,tagY+3,ref,14,rover?'#dbecf0':'#d5f1ea')}
      </g>
      <rect class="halo" x="${3-w/2}" y="${3-h/2}" width="${w-6}" height="${h-6}" rx="9" fill="none" pointer-events="none"/>
    </g>`;
  }).join('');
  // Namespace paint servers so simultaneous board instances cannot share a gradient.
  containerEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 630" class="hardware" role="group" aria-label="${rover?'Autonomous rover':'Controller PCB'}">
    ${materials()}<g aria-hidden="true">${rover?chassis():pcbBase()}</g>${drawing}
    <g class="effects" aria-hidden="true" pointer-events="none"></g></svg>`
    .replaceAll('id="',`id="${prefix}`).replaceAll('url(#',`url(#${prefix}`);
  const svg = containerEl.querySelector('svg');
  const effects = svg.querySelector('.effects');
  const nodes = new Map([...svg.querySelectorAll('.hotspot')].map(el=>[el.dataset.hotspot,el]));
  const positions = new Map(parts.map(([id,ref,x,y])=>[id,{ref,x,y}]));
  const timers = new Set();
  const events = new AbortController();
  const listen = (type,fn) => svg.addEventListener(type,fn,{signal:events.signal});
  const name = id => labelsMap[id] || id.replaceAll('_',' ');
  function setQuizMode(enabled) {
    for (const [id,node] of nodes) {
      node.setAttribute('aria-label',enabled ? positions.get(id).ref : name(id));
    }
  }
  setQuizMode(mode === 'spotter');
  function setHotspotState(id,state) {
    const node = nodes.get(id);
    if (!node) return;
    node.classList.remove('good','bad','hot');
    if (['good','bad','hot'].includes(state)) node.classList.add(state);
  }
  function clearStates() {
    for (const id of nodes.keys()) setHotspotState(id,'idle');
    effects.replaceChildren();
    timers.forEach(clearTimeout);
    timers.clear();
  }
  function highlightHotspot(id) {
    for (const node of nodes.values()) node.classList.remove('hot');
    setHotspotState(id,'hot');
  }
  function triggerSmoke(id) {
    const point = positions.get(id);
    if (!point) return;
    effects.insertAdjacentHTML('beforeend',`<g transform="translate(${point.x} ${point.y})">
      <g class="spark">${circle(0,0,18,'#ffdd81','#fc7424',6)}
      ${repeat(8,i=>at(0,0,path('M0 -26L-4 -41L4 -36L0 -58','#ff9129',5),i*45))}</g>
      ${repeat(5,i=>`<circle class="puff" cx="${(i%3-1)*17}" cy="-15" r="${13+i*2}" style="animation-delay:${i*.105}s"/>`)}
      </g>`);
    const puff = effects.lastElementChild;
    const timer = setTimeout(()=>{ puff.remove(); timers.delete(timer); },1750);
    timers.add(timer);
  }
  const hit = event => event.target.closest('.hotspot') ||
    nodes.get(event.target.closest('[data-linked]')?.dataset.linked);
  listen('pointerover',e=>{
    const node = hit(e);
    if (node && !node.contains(e.relatedTarget)) onHotspotHover?.(node.dataset.hotspot);
  });
  listen('focusin',e=>{ if (hit(e)) onHotspotHover?.(hit(e).dataset.hotspot); });
  listen('click',e=>{ if (hit(e)) onHotspotSelect?.(hit(e).dataset.hotspot); });
  listen('keydown',e=>{
    if (hit(e) && ['Enter',' '].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) onHotspotSelect?.(hit(e).dataset.hotspot);
    }
  });
  function destroy() {
    events.abort();
    clearStates();
    svg.remove();
    nodes.clear();
  }
  return {setHotspotState,clearStates,highlightHotspot,triggerSmoke,setQuizMode,destroy};
}

if (typeof window !== 'undefined') window.WorkbenchSVG = {renderBoard,PCB_HOTSPOTS,ROVER_HOTSPOTS};

