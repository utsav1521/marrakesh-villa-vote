/* Road to Marrakech: a small running-and-jumping game drawn on a canvas.
   Loaded by index.html the first time the Game tab is opened.
   Everything is drawn in code; there are no image or sound files. */
(()=>{
const TOTAL=26000;          // length of the run in game pixels
const KM=2800;              // roughly the distance by road from Belgium
const ROAD_PTS=240;         // points for covering the whole distance
// Countries on the way, by share of the run. Stretched so each one gets a fair turn, not to scale.
const LANDS=[['Belgium',0],['France',.2],['Spain',.4],['Morocco',.65]];
const landAt=p=>LANDS.reduce((n,l,i)=>p>=l[1]?i:n,0);
const GRAV=2200,JUMP=820,JUMP2=700;
const HEARTS=3,ORANGE_PTS=5,HEART_PTS=50;
const TAU=Math.PI*2;
// Every hurdle is low enough to clear with one jump. from/to = the part of the road where it appears.
const HURDLES=[
 {t:'frites',w:36,h:46,from:0,to:.25},
 {t:'bale',w:46,h:42,from:0,to:.6},
 {t:'barrel',w:56,h:38,from:.18,to:.6},
 {t:'cart',w:62,h:46,from:.38,to:1},
 {t:'cactus',w:36,h:46,from:.42,to:1},
 {t:'pots',w:38,h:40,from:.62,to:1},
 {t:'rugs',w:58,h:38,from:.65,to:1},
 {t:'camel',w:96,h:48,from:.65,to:1}
];
const lerp=(a,b,t)=>a+(b-a)*t;
const ramp=(p,a,b)=>{const t=Math.max(0,Math.min(1,(p-a)/(b-a)));return t*t*(3-2*t)};
const km=p=>Math.ceil(KM*(1-p)).toLocaleString('en');
const mix=(a,b,t)=>`rgb(${a.map((v,i)=>Math.round(lerp(v,b[i],t))).join(',')})`;
const hash=n=>{const x=Math.sin(n*127.1+11.7)*43758.5453;return x-Math.floor(x)};
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

function mount(root){
 const cv=root.querySelector('canvas'),c=cv.getContext('2d');
 const ov=root.querySelector('.g-over'),ovT=ov.querySelector('h2'),ovP=ov.querySelector('p'),btn=ov.querySelector('button');
 const pauseBtn=root.querySelector('.g-pause'),live=root.querySelector('.g-live');
 let W=800,H=420,G=350,PX=90,scale=1;
 let state='ready',raf=0,last=0,lockUntil=0;
 let dist,y,vy,jumps,phase,hearts,oranges,safe,items,nextAt,clock,buffer,puffs,celebrate;
 let best=Number(store.get('runBest'))||0;

 function reset(){
  dist=0;y=0;vy=0;jumps=0;phase=0;hearts=HEARTS;oranges=0;safe=0;items=[];nextAt=900;clock=0;buffer=0;puffs=[];celebrate=0;
 }
 const score=()=>Math.floor(dist/TOTAL*ROAD_PTS)+oranges*ORANGE_PTS+(state==='won'?hearts*HEART_PTS:0);
 const progress=()=>Math.min(1,dist/TOTAL);
 // Narrow screens show less road ahead, so the top speed is lower there.
 const speed=()=>lerp(290,Math.min(500,(W-PX)/.95),progress());

 function show(title,text,label){ovT.textContent=title;ovP.textContent=text;btn.textContent=label;ov.hidden=false;pauseBtn.hidden=true}
 function run(){
  ov.hidden=true;pauseBtn.hidden=false;state='running';last=0;
  cv.focus({preventScroll:true});
  const r=root.getBoundingClientRect();if(r.bottom>innerHeight||r.top<120)root.scrollIntoView({block:'center'});
  loop();
 }
 function start(){if(performance.now()<lockUntil)return;if(state!=='paused')reset();run()}
 function pause(){if(state!=='running')return;state='paused';show('Paused','Marrakech can wait a minute.','Keep running')}
 function finish(won){
  state=won?'won':'over';
  const s=score(),record=s>best;if(record){best=s;store.set('runBest',s)}
  const text=(won?`You made it with ${hearts} ${hearts===1?'heart':'hearts'} left and ${oranges} ${oranges===1?'orange':'oranges'}.`:`${km(progress())} km still to go. You picked up ${oranges} ${oranges===1?'orange':'oranges'}.`)
   +` Score ${s}${record?', your best yet!':`. Your best is ${best}.`}`;
  // A short lock stops a last frantic tap from starting the next run straight away.
  lockUntil=performance.now()+700;btn.disabled=true;
  show(won?'Welcome to Marrakech!':'Out of hearts',text,'Run again');live.textContent=ovT.textContent+' '+text;
  setTimeout(()=>{btn.disabled=false;if(state!=='running'&&root.offsetParent)btn.focus({preventScroll:true})},700);
 }

 function jump(){
  if(state!=='running')return;
  if(jumps<2){vy=jumps?JUMP2:JUMP;jumps++;buffer=0;puff(4)}
  else buffer=.13; // pressed just before landing: jump as soon as the feet touch down
 }
 function puff(n){for(let i=0;i<n;i++)puffs.push({x:dist-6+Math.random()*12,y:y+Math.random()*6,r:3+Math.random()*4,a:1})}

 function spawn(){
  const p=progress(),v=speed();
  const kinds=HURDLES.filter(h=>p>=h.from&&p<=h.to),h=kinds[Math.floor(Math.random()*kinds.length)];
  const x=nextAt;
  items.push({...h,x});
  const roll=Math.random();
  if(roll<.4)[-46,0,46].forEach((d,i)=>items.push({t:'orange',x:x+h.w/2+d,y:i===1?128:104,w:22,h:22}));
  const gap=v*lerp(1.5,1.2,p)+Math.random()*v*lerp(1.1,.8,p);
  if(roll>.65)[-34,0,34].forEach(d=>items.push({t:'orange',x:x+h.w/2+gap/2+d,y:26,w:22,h:22}));
  nextAt=x+h.w+gap;
 }

 function tick(dt){
  clock+=dt;
  for(const p of puffs){p.a-=dt*2.4;p.r+=dt*14}
  puffs=puffs.filter(p=>p.a>0);
  if(state==='won'){celebrate+=dt;if(y<=0&&vy<=0){y=0;vy=celebrate%1.2<.1?360:0}}
  if(state==='running'){
   const v=speed();dist+=v*dt;phase+=v*dt*.034;safe=Math.max(0,safe-dt);buffer=Math.max(0,buffer-dt);
  }
  if(y>0||vy>0){vy-=GRAV*dt;y+=vy*dt;if(y<=0){y=0;vy=0;jumps=0;if(state==='running'){puff(3);if(buffer>0)jump()}}}
  if(state!=='running')return;

  while(nextAt<dist+W+200&&nextAt<TOTAL-900)spawn();
  for(const it of items){
   const left=it.x-dist,orange=it.t==='orange',inset=orange?-4:7;
   // The runner is about 24 wide and 62 tall, centred on x = 0.
   if(left+inset>12||left+it.w-inset<-12)continue;
   if(orange){if(!it.got&&y<it.y+it.h+4&&y+66>it.y){it.got=true;oranges++}}
   else if(!safe&&!it.hit&&y<it.h-6){
    it.hit=true;hearts--;safe=1.5;puff(8);
    if(hearts<=0){draw();return finish(false)}
   }
  }
  items=items.filter(it=>!it.got&&it.x+it.w>dist-PX-60);
  if(dist>=TOTAL){dist=TOTAL;finish(true)}
 }

 function loop(){
  cancelAnimationFrame(raf);
  raf=requestAnimationFrame(t=>{
   if(!root.offsetParent){pause();return}
   const dt=last?Math.min(.04,(t-last)/1000):0;last=t;
   tick(dt);draw();
   if(state==='running'||state==='won'&&celebrate<8||y>0)loop();
  });
 }

 /* ---------- Drawing ---------- */
 const disc=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.fill()};
 const oval=(x,y,rx,ry,a=0)=>{c.beginPath();c.ellipse(x,y,rx,ry,a,0,TAU);c.fill()};
 const box=(x,y,w,h,r=0)=>{c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);c.fill()};
 const poly=(...p)=>{c.beginPath();for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.closePath();c.fill()};
 const line=(w,col,...p)=>{c.lineWidth=w;c.strokeStyle=col;c.lineCap=c.lineJoin='round';c.beginPath();for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);c.stroke()};

 function sky(p){
  const g=c.createLinearGradient(0,0,0,G);
  g.addColorStop(0,mix([104,178,232],[52,48,120],p));g.addColorStop(.65,mix([190,224,240],[226,116,92],p));g.addColorStop(1,mix([253,236,205],[255,190,110],p));
  c.fillStyle=g;c.fillRect(0,0,W,H);
  const sx=W*.72,sy=lerp(110,G-95,p);
  c.fillStyle='rgba(255,240,190,.28)';disc(sx,sy,52);c.fillStyle=mix([255,244,200],[255,214,120],p);disc(sx,sy,32);
 }
 function mountains(p){
  const grow=lerp(.2,1,ramp(p,.3,.75)),snow=ramp(p,.5,.75);
  const step=170,off=dist*.06,first=Math.floor(off/step)-1;
  for(let i=first;i*step-off<W+step;i++){
   const x=i*step-off,h=(90+hash(i)*80)*grow,w=170+hash(i+50)*60,top=G-40-h;
   c.fillStyle=mix([138,170,178],[92,70,128],p);poly(x-w,G,x,top,x+w,G);
   if(!snow)continue;c.globalAlpha=snow;
   // Snow on the Atlas peaks
   const s=.26,sw=w*s,sh=(h+40)*s;
   c.fillStyle=mix([246,250,255],[255,214,196],p);poly(x,top,x+sw,top+sh,x+sw*.4,top+sh*.75,x,top+sh*1.15,x-sw*.45,top+sh*.75,x-sw,top+sh);c.globalAlpha=1;
  }
 }
 function palm(x,b,s){
  line(6*s,'#7a4f32',x,b,x+5*s,b-32*s,x+3*s,b-64*s);
  c.lineWidth=5*s;c.strokeStyle='#3e7a4a';
  for(const [dx,dy] of [[-34,4],[-28,-16],[-8,-26],[18,-24],[34,-8],[34,12]]){c.beginPath();c.moveTo(x+3*s,b-64*s);c.quadraticCurveTo(x+dx*.6*s,b-(64-dy*.9+16)*s,x+dx*s,b-(64-dy-8)*s);c.stroke()}
 }
 function tree(x,b,s,land){
  line(6*s,'#6b4a2f',x,b,x,b-30*s);
  if(land===1){c.fillStyle='#3f7d46';oval(x,b-52*s,11*s,38*s);c.fillStyle='rgba(255,255,255,.12)';oval(x-3*s,b-58*s,4*s,24*s)}
  else{c.fillStyle=land?'#7d9160':'#4b8f4a';disc(x-13*s,b-40*s,14*s);disc(x+13*s,b-40*s,14*s);disc(x,b-54*s,16*s)}
 }
 function house(x,land,i){
  const w=land?66+hash(i+7)*24:44,h=land?36:52+hash(i+8)*14,t=G-h;
  if(!land)for(let k=0;k<2;k++){ // Flemish brick houses with stepped gables
   const a=x+k*48,q=t+k*9;
   c.fillStyle=k?'#d9b26a':'#a8483a';c.fillRect(a,q,w,G-q);for(let n=1;n<4;n++)c.fillRect(a+n*6,q-n*8,w-n*12,9);
   c.fillStyle='#fff6df';for(const [u,v] of [[9,10],[26,10],[26,30]])c.fillRect(a+u,q+v,9,12);
   c.fillStyle='#3a2a2a';c.fillRect(a+9,G-20,11,20);
  }else{ // French farmhouse with a slate roof, or a white Spanish one with red tiles
   c.fillStyle=land===1?'#ecdcb8':'#faf5ea';c.fillRect(x,t,w,h);
   c.fillStyle=land===1?'#5d6b80':'#c4603a';if(land===1)poly(x-6,t,x+10,t-22,x+w-10,t-22,x+w+6,t);else poly(x-5,t,x+w/2,t-15,x+w+5,t);
   c.fillStyle=land===1?'#7391b5':'#3d6fa5';c.fillRect(x+w-24,t+9,10,12);c.fillRect(x+30,t+9,10,12);box(x+10,G-22,12,22,land===1?0:[6,6,0,0]);
  }
 }
 function hills(p){
  const off=dist*.28;
  const dry=ramp(p,.25,.6);
  c.fillStyle=`rgb(${[0,1,2].map(i=>Math.round(lerp([122,172,92][i],lerp([222,176,120][i],[158,86,74][i],p),dry))).join(',')})`;
  c.beginPath();c.moveTo(0,G);
  for(let x=0;x<=W+12;x+=12){const u=x+off;c.lineTo(x,G-34-Math.sin(u*.006)*14-Math.sin(u*.0137)*8)}
  c.lineTo(W+12,G);c.fill();
  const step=210,first=Math.floor(off/step)-1;
  for(let i=first;i*step-off<W+100;i++){
   const x=i*step-off+hash(i+9)*90;
   const land=landAt((i*step-W*.5)/(TOTAL*.28)),plant=hash(i+3)<.5,size=.8+hash(i+5)*.35;
   if(land<3){if(plant)tree(x,G,size,land);else house(x,land,i)}
   else if(plant)palm(x,G,size);
   else{ // flat-roofed village house
    const w=62+hash(i+7)*34,h=34+hash(i+8)*22;
    c.fillStyle=mix([206,128,88],[142,72,66],p);c.fillRect(x,G-h,w,h);c.fillRect(x+w*.58,G-h-18,w*.32,18);
    c.fillStyle=mix([110,58,44],[255,205,110],p);box(x+12,G-22,12,22,[6,6,0,0]);c.fillRect(x+w-24,G-h+10,9,9);
   }
  }
 }
 function road(p){
  const red=ramp(p,.35,.7);
  c.fillStyle=mix([134,128,126],[142,68,56],red);c.fillRect(0,G,W,H-G);
  c.fillStyle=mix([176,170,160],[186,106,76],red);c.fillRect(0,G,W,9);
  c.fillStyle='rgba(60,20,15,.2)';
  const step=64,first=Math.floor(dist/step)-2;
  for(let i=first;i*step-dist<W;i++){const x=i*step-dist+hash(i)*50;box(x,G+20+hash(i+20)*(H-G-32),8+hash(i+30)*20,3,2)}
 }
 function city(p){
  const x=PX+TOTAL-dist;if(x-90>W)return;
  const wall=mix([204,112,74],[186,92,68],p),dark='#8d4433',b=G+4;
  // Tower behind the walls
  c.fillStyle=mix([214,150,102],[214,134,92],p);c.fillRect(x+165,b-240,54,240);c.fillRect(x+179,b-268,26,28);
  c.fillStyle='#2b7a6b';c.fillRect(x+165,b-232,54,7);
  c.fillStyle=dark;box(x+178,b-212,10,26,[5,5,0,0]);box(x+196,b-212,10,26,[5,5,0,0]);box(x+186,b-160,12,28,[6,6,0,0]);
  c.fillStyle='#f2a900';disc(x+192,b-273,6);disc(x+192,b-283,4);
  palm(x+120,b-60,1.1);palm(x+262,b-50,1.2);
  c.fillStyle=wall;c.fillRect(x+60,b-100,W+200,100);
  for(let i=0;i<40;i++)c.fillRect(x+64+i*26,b-112,15,13);
  // Gate, with a horseshoe arch
  c.fillRect(x-68,b-158,136,158);for(let i=0;i<6;i++)c.fillRect(x-68+i*24.4,b-170,14,13);
  c.fillStyle='#e6b98a';box(x-50,b-140,100,140,[50,50,0,0]);
  c.fillStyle='#4a1f22';disc(x,b-88,38);c.fillRect(x-31,b-80,62,80);
  c.fillStyle='rgba(255,196,96,.35)';disc(x,b-84,24);
 }

 const draws={
  frites(){ // a giant paper cone of fries
   for(let i=0;i<7;i++){c.save();c.translate(6+i*4,-24);c.rotate((i-3)*.09);c.fillStyle=i%2?'#f7c948':'#eab02c';box(-2.5,-16-hash(i)*8,5,24,1);c.restore()}
   c.fillStyle='#fff';poly(2,-28,34,-28,25,0,11,0);c.fillStyle='#c62f2f';poly(4.5,-20,31.5,-20,29,-11,7,-11);
  },
  bale(){
   c.fillStyle='#d9ae4e';disc(23,-21,21);c.lineWidth=2;c.strokeStyle='#a87f2e';
   for(const r of [16,11,6]){c.beginPath();c.arc(23,-21,r,.4,5.8);c.stroke()}
   line(2,'#d9ae4e',3,-3,-2,-7);line(2,'#d9ae4e',42,-3,48,-6);
  },
  barrel(){
   c.fillStyle='#8a5a34';box(2,-36,52,36,13);c.fillStyle='#a26d42';box(6,-29,44,8,4);
   c.fillStyle='#4b4f5c';c.fillRect(12,-36,4,36);c.fillRect(40,-36,4,36);c.fillStyle='#3a2414';disc(28,-18,3);
  },
  pots(){
   for(const [x,s,col] of [[11,1,'#b4532f'],[28,.82,'#cf7a45']]){
    c.fillStyle=col;oval(x,-15*s,11*s,15*s);box(x-5*s,-38*s,10*s,14*s);box(x-8*s,-41*s,16*s,5*s,2);
    line(2,'#f2d3a0',x-10*s,-18*s,x-5*s,-14*s,x,-18*s,x+5*s,-14*s,x+10*s,-18*s);
   }
  },
  cactus(){
   c.fillStyle='#3f8a50';oval(18,-13,10,14);oval(8,-30,8,11,-.4);oval(27,-31,9,12,.4);oval(18,-40,6,8);
   c.fillStyle='#d6336c';disc(4,-41,3);disc(32,-43,3);disc(19,-48,3);
   c.fillStyle='#d8f0cf';for(const [x,y] of [[14,-16],[21,-10],[20,-20],[7,-30],[27,-28],[29,-36]])disc(x,y,1.2);
  },
  rugs(){
   for(const [x,y,a,b] of [[14,-11,'#b3261e','#f2a900'],[42,-11,'#1d3fbb','#f4e3c1'],[28,-29,'#137a3c','#f2a900']]){
    c.fillStyle=a;disc(x,y,12);c.lineWidth=2.5;c.strokeStyle=b;
    c.beginPath();c.arc(x,y,7.5,0,TAU);c.stroke();c.beginPath();c.arc(x,y,3,0,5);c.stroke();
   }
  },
  cart(){
   c.fillStyle='#f28c1b';for(const [x,y] of [[14,-37],[25,-38],[36,-38],[47,-37],[20,-44],[31,-45],[42,-44]])disc(x,y,6);
   c.fillStyle='#8a5a34';box(4,-34,54,18,3);line(2,'#6b4326',6,-25,56,-25);line(4,'#6b4326',56,-28,66,-34);
   for(const x of [16,46]){c.fillStyle='#4a2d1a';disc(x,-10,10);c.fillStyle='#c79a62';disc(x,-10,6);c.fillStyle='#4a2d1a';disc(x,-10,2)}
  },
  camel(){ // resting on the road, looking back at the runner
   c.fillStyle='#c4935a';oval(56,-16,37,16);oval(56,-32,17,15);
   line(10,'#c4935a',26,-16,13,-24,13,-44);c.fillStyle='#c4935a';oval(8,-48,10,6,-.1);poly(13,-52,16,-59,19,-51);
   line(7,'#a87a45',32,-4,54,-4);line(7,'#a87a45',62,-4,84,-4);line(3,'#a87a45',92,-18,95,-8);
   c.fillStyle='#b3261e';poly(40,-33,72,-33,76,-15,36,-15);line(2.5,'#f2a900',38,-20,74,-20);
   c.fillStyle='#2a1a10';disc(8,-50,1.6);line(1.5,'#7a5530',0,-45,5,-45);
  },
  orange(it){
   const b=Math.sin(clock*5+it.x)*3-it.y-11;
   c.fillStyle='#f28c1b';disc(11,b,10);c.fillStyle='rgba(255,255,255,.4)';disc(8,b-4,3);c.fillStyle='#3e7a4a';oval(15,b-11,5,2.6,-.5);
  }
 };

 function limb(x,y0,a,l1,b,l2,w,col,foot){
  const kx=x+Math.sin(a)*l1,ky=y0+Math.cos(a)*l1,ex=kx+Math.sin(b)*l2,ey=ky+Math.cos(b)*l2;
  line(w,col,x,y0,kx,ky,ex,ey);if(foot){c.fillStyle=foot;oval(ex+3,ey,6,3.4,-b*.6)}
 }
 function runner(){
  if(safe&&state==='running'&&Math.floor(clock*14)%2)return;
  const idle=state==='ready'||state==='won',air=y>0,s=idle?0:Math.sin(phase),k=idle?0:Math.cos(phase);
  c.save();c.translate(PX,G+3-y-(idle||air?0:Math.abs(k)*3));
  const leg=(q,r,col,shoe)=>{const a=air&&!idle?(q>0?.95:-.5):s*q*.85,b=air&&!idle?(q>0?-.5:-1.3):a-.12-Math.max(0,k*q)*1.25;limb(0,-27,a,13,b,13,7,col,shoe)};
  const arm=(q,col)=>{const a=state==='won'?2.7*q:air&&!idle?1.6*q:-s*q*.9;limb(1,-46,a,10,state==='won'?a:a+(idle?.2:1),10,5,col)};
  c.rotate(idle?0:.1);
  leg(-1,0,'#17245f','#5a3422');arm(-1,'#a5673f');
  // Backpack with a rolled blanket
  c.fillStyle='#c4572f';box(-19,-50,14,24,5);c.fillStyle='#8f3b1d';box(-18,-38,8,9,2);c.fillStyle='#2b7a6b';box(-20,-56,16,7,3.5);
  // Shirt, scarf, head and straw hat
  c.fillStyle='#f4f1e8';box(-7,-51,15,27,6);c.fillStyle='#1d3fbb';box(-7,-29,15,6,2);
  const f=Math.sin(clock*13)*4;line(5,'#d6336c',-2,-51,-13,-53+f*.4,-24,-51+f);line(6,'#d6336c',-4,-51,7,-51);
  c.fillStyle='#bd7d50';disc(3,-60,8);c.fillStyle='#3b2417';box(-6,-65,7,9,3);c.fillStyle='#23150d';disc(7,-60,1.3);
  c.fillStyle='#e8c27a';oval(3,-66,15,3.6,-.05);box(-5,-75,16,10,[7,7,0,0]);c.fillStyle='#b3261e';c.fillRect(-5,-69,16,3);
  leg(1,0,'#1f3183','#6e4029');arm(1,'#bd7d50');
  c.restore();
 }
 function heart(x,y0,on){
  c.fillStyle=on?'#ff5a5f':'rgba(255,255,255,.28)';c.beginPath();c.moveTo(x,y0+7);c.bezierCurveTo(x-15,y0-3,x-7,y0-13,x,y0-5);c.bezierCurveTo(x+7,y0-13,x+15,y0-3,x,y0+7);c.fill();
 }
 function hud(p){
  const small=W<620,bw=small?W-24:W-300,bx=small?12:150,by=small?52:12;
  c.fillStyle='rgba(12,18,58,.66)';box(12,12,96,32,16);box(W-92,12,80,32,16);box(bx,by,bw,32,16);
  for(let i=0;i<HEARTS;i++)heart(34+i*26,29,i<hearts);
  c.fillStyle='#f28c1b';disc(W-70,28,8);
  c.fillStyle='#fff';c.textBaseline='middle';c.font='600 16px Outfit,system-ui,sans-serif';c.textAlign='left';c.fillText(oranges,W-54,29);
  c.font='600 14px Outfit,system-ui,sans-serif';
  const label=p>=1?'Marrakech!':`${km(p)} km to Marrakech`;
  c.fillText(label,bx+16,by+17);
  const lx=bx+176,lw=bw-176-22;
  c.fillStyle='rgba(255,255,255,.3)';box(lx,by+13,lw,6,3);c.fillStyle='#f2a900';box(lx,by+13,Math.max(6,lw*p),6,3);c.fillStyle='#fff';disc(lx+lw*p,by+16,6);
 }
 function signpost(p){ // which country we are in
  const name=LANDS[landAt(p)][0];
  c.font='600 14px Outfit,system-ui,sans-serif';c.textAlign='left';c.textBaseline='middle';
  c.fillStyle='rgba(12,18,58,.66)';box(12,H-42,c.measureText(name).width+28,30,15);c.fillStyle='#fff';c.fillText(name,26,H-26);
 }
 function draw(){
  const p=progress();
  c.setTransform(scale,0,0,scale,0,0);c.globalAlpha=1;
  sky(p);mountains(p);hills(p);city(p);road(p);
  for(const it of items){if(it.got)continue;c.save();c.translate(it.x-dist+PX,G+3);if(it.hit)c.globalAlpha=.55;draws[it.t](it);c.restore()}
  for(const q of puffs){c.fillStyle=`rgba(240,205,165,${q.a*.7})`;disc(q.x-dist+PX,G-q.y,q.r)}
  c.fillStyle='rgba(50,15,15,.22)';oval(PX,G+5,Math.max(8,18-y*.06),3.5);
  runner();
  if(state!=='ready')hud(p);
  signpost(p);
 }

 function resize(){
  const w=root.clientWidth;if(!w)return;
  const phone=w<600,h=phone?340:420,dpr=Math.min(2,window.devicePixelRatio||1);
  H=phone?460:420;const z=h/H;W=w/z;G=H-64;PX=phone?56:110;scale=z*dpr;
  root.style.height=h+'px';cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);draw();
 }

 /* ---------- Controls ---------- */
 btn.addEventListener('click',start);
 pauseBtn.addEventListener('click',pause);
 cv.addEventListener('pointerdown',e=>{if(state==='running'){e.preventDefault();jump()}});
 cv.addEventListener('contextmenu',e=>e.preventDefault());
 document.addEventListener('keydown',e=>{
  if(!root.offsetParent||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]')||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  const onButton=!!e.target.closest('button,a');
  if(e.code==='Escape'||e.code==='KeyP')return pause();
  if(e.code==='ArrowUp'||e.code==='KeyW'||e.code==='Space'&&!onButton){
   if(state==='running'){e.preventDefault();if(!e.repeat)jump()}
   else if(e.code==='Space'){e.preventDefault();if(!e.repeat)start()}
  }
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});

 reset();
 new ResizeObserver(resize).observe(root);resize();
 if(document.fonts)document.fonts.ready.then(draw);
 if(best)ovP.textContent+=` Your best score is ${best}.`;
 return {pause,jump,start,tick,draw,peek:()=>({state,dist,y,vy,jumps,hearts,oranges,items,W,PX,speed:speed(),score:score()})};
}
window.RoadGame={mount};
})();
