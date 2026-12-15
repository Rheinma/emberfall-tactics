// Emberfall Tactics — illustration-style figures drawn in code, no image assets.
// Taller proportions (~3.2 heads), layered cloth/armour, hair, detailed faces/weapons.
import { CLASSES } from './data.js';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v) => Math.max(0, Math.min(255, v));
  return `rgb(${cl((n >> 16) + amt)},${cl(((n >> 8) & 0xff) + amt)},${cl((n & 0xff) + amt)})`;
}
const INK = 'rgba(26,18,12,0.88)';
function ell(ctx,x,y,rx,ry,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
function cir(ctx,x,y,r,c){ell(ctx,x,y,r,r,c);}
function poly(ctx,pts,c,stroke){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.95;ctx.stroke();}}
function curve(ctx,pts,c,stroke){ // smooth closed shape through points
  ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];
    ctx.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2);}
  ctx.closePath();ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.95;ctx.stroke();}}
function limb(ctx,x1,y1,x2,y2,w,c){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
function line(ctx,x1,y1,x2,y2,w,c){limb(ctx,x1,y1,x2,y2,w,c);}
function grad(ctx,x0,y0,x1,y1,stops){const g=ctx.createLinearGradient(x0,y0,x1,y1);
  for(const [o,c] of stops)g.addColorStop(o,c);return g;}

function weapon(ctx,kind,hx,hy,accent,time,rot=0){
  ctx.save();ctx.translate(hx,hy);ctx.rotate(rot);ctx.scale(1.18,1.18);
  if(kind==='sword'){ctx.rotate(-0.55);
    poly(ctx,[[-2.8,0],[2.8,0],[1.9,-38],[0,-47],[-1.9,-38]],grad(ctx,-3,0,3,0,[[0,'#f2f6fb'],[0.5,'#c3cedd'],[1,'#8d9db2']]),INK);
    line(ctx,0,-2,0,-42,1.1,'rgba(90,110,135,0.8)');
    line(ctx,-1.9,-3,-1.3,-34,1.5,'rgba(255,255,255,0.95)');
    line(ctx,1.9,-3,1.3,-34,1.3,'rgba(70,90,115,0.75)');
    poly(ctx,[[-8,-3],[8,-3],[6,1.5],[-6,1.5]],accent,INK);
    ctx.fillStyle='#4a2f1a';ctx.fillRect(-2,1.5,4,8);
    for(let i=0;i<3;i++)line(ctx,-2,3.5+i*2.4,2,5+i*2.4,1,'#8a5a33');
    cir(ctx,0,12,3.6,accent);cir(ctx,-1,11,1.2,'#fff2c8');cir(ctx,0,-1,2.1,'#e84d3d');cir(ctx,-0.7,-1.7,0.8,'#ffd8d0');
  }else if(kind==='axe'){ctx.rotate(0.4);
    ctx.fillStyle='#5d3d20';ctx.fillRect(-2.4,-36,4.8,48);
    line(ctx,-1,-34,-1,8,1.2,'#8a5a33');
    curve(ctx,[[2,-38],[19,-33],[20,-14],[4,-16]],grad(ctx,0,-38,21,-14,[[0,'#eef3f9'],[1,'#93a3b5']]),INK);
    curve(ctx,[[4,-20],[19,-24],[20,-14],[4,-16]],'rgba(120,140,165,0.55)');
    ctx.strokeStyle='rgba(255,255,255,0.9)';ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(2,-26,17.5,-0.66,0.66);ctx.stroke();
    cir(ctx,3,-27,2.6,'#5d4326');
  }else if(kind==='club'){ctx.rotate(0.55);ctx.scale(0.78,0.9);
    curve(ctx,[[-3,10],[4,10],[9,-24],[4,-40],[-6,-38],[-9,-22]],grad(ctx,-9,0,9,0,[[0,'#8a683f'],[1,'#5d4326']]),INK);
    for(const [x,y,r] of [[-3,-16,3],[4,-28,2.6],[0,-34,2.2],[-5,-26,2]])cir(ctx,x,y,r,'#4a3319');
    for(let i=0;i<4;i++)cir(ctx,-2+i*2,-38+i*1.5,1.6,'#c8cfd8');
    for(const [x,y] of [[-7,-30],[7,-20]])poly(ctx,[[x-2,y],[x+2,y],[x,y-4.6]],'#c8cfd8',INK);
    ctx.fillStyle='#3a3a42';ctx.fillRect(-4.6,-6,9.2,3.4);cir(ctx,0,-4.3,1.5,'#d9b45b');
  }else if(kind==='bow'){
    ctx.strokeStyle='#6b421f';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,-10,27,-1.32,1.32);ctx.stroke();
    ctx.strokeStyle='#a87c4f';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(-1,-10,27,-1.32,1.32);ctx.stroke();
    const t=[27*Math.cos(-1.32),-10+27*Math.sin(-1.32)],b=[27*Math.cos(1.32),-10+27*Math.sin(1.32)];
    line(ctx,t[0],t[1],-9,-10,1.1,'rgba(245,245,235,0.95)');
    line(ctx,b[0],b[1],-9,-10,1.1,'rgba(245,245,235,0.95)');
    limb(ctx,-9,-10,18,-10,2.2,'#b8895a');
    poly(ctx,[[18,-13.5],[26,-10],[18,-6.5]],'#e8eef5',INK);
    poly(ctx,[[-9,-10],[-15,-14],[-13,-10],[-15,-6]],'#c0392b');
  }else if(kind==='staff'){
    ctx.fillStyle='#54371d';ctx.fillRect(-2.2,-40,4.4,54);
    line(ctx,-0.8,-38,-0.8,10,1.2,'#8a5a33');
    for(let i=0;i<3;i++){ctx.strokeStyle=accent;ctx.lineWidth=1.6;
      ctx.beginPath();ctx.arc(0,-30+i*12,3.4,0.4,Math.PI*1.5);ctx.stroke();}
    const glow=0.75+Math.sin(time*4)*0.25;
    cir(ctx,0,-47,11,`rgba(255,170,60,${0.32*glow})`);
    cir(ctx,0,-47,7.4,accent);cir(ctx,-2.4,-50,2.6,'rgba(255,255,255,0.95)');
    curve(ctx,[[-3,-52],[0,-60],[3.4,-52],[0,-55]],accent);
    curve(ctx,[[-1.6,-53],[0,-58],[1.8,-53],[0,-55]],'#fff2c8');
    poly(ctx,[[-5,-40],[5,-40],[2,-34],[-2,-34]],'#d9b45b',INK);
  }else if(kind==='mace'){ctx.rotate(-0.45);
    ctx.fillStyle='#54371d';ctx.fillRect(-2.2,-24,4.4,34);
    cir(ctx,0,-31,9.2,'#e3c06a');
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
      ctx.fillStyle=i%2?'#e8c877':'#d9b45b';ctx.beginPath();
      ctx.moveTo(Math.cos(a)*6,-31+Math.sin(a)*6);
      ctx.lineTo(Math.cos(a+0.42)*6,-31+Math.sin(a+0.42)*6);
      ctx.lineTo(Math.cos(a+0.21)*12.4,-31+Math.sin(a+0.21)*12.4);
      ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(90,64,20,0.8)';ctx.lineWidth=1;ctx.stroke();}
    cir(ctx,0,-31,6.8,'#e3c06a');
    cir(ctx,-3,-34,2.4,'#fff2c8');
  }else if(kind==='dagger'){ctx.rotate(0.75);
    poly(ctx,[[-2.4,0],[2.4,0],[1.5,-21],[0,-27],[-1.5,-21]],grad(ctx,-3,0,3,0,[[0,'#f2f6fb'],[1,'#93a3b5']]),INK);
    line(ctx,-1.7,-2,-1,-22,1.3,'rgba(255,255,255,0.95)');
    poly(ctx,[[-6,-2],[6,-2],[4.5,1.5],[-4.5,1.5]],accent,INK);
    ctx.fillStyle='#2c2c34';ctx.fillRect(-1.8,1.5,3.6,8);cir(ctx,0,11.5,2.6,accent);
    curve(ctx,[[-1,-24],[1.4,-24],[0.4,-19]],'rgba(87,199,184,0.85)');cir(ctx,0.2,-28.5,1.4,'#57c7b8');
  }else if(kind==='spear'){ctx.rotate(0.28);
    ctx.fillStyle='#54371d';ctx.fillRect(-2.2,-46,4.4,60);
    poly(ctx,[[-4.5,-44],[4.5,-44],[0,-62]],grad(ctx,-5,0,5,0,[[0,'#f2f6fb'],[1,'#93a3b5']]),INK);
    curve(ctx,[[0,-42],[16,-37],[13,-22],[0,-29]],accent,INK);
    poly(ctx,[[3,-38],[11,-35],[4,-32]],'#ffd94d');cir(ctx,0,-44,2.4,'#d9b45b');
  }
  ctx.restore();
}

function hairBack(ctx,cls,c,hy){
  const hair={archer:'#6b4423',mage:'#8a3b26',cleric:'#2e2015',rogue:'#1e2430'}[cls];
  if(!hair)return;
  curve(ctx,[[-10,hy-8],[-13,hy+8],[-11,hy+26],[-6,hy+18],[-7,hy]],hair,INK);
  curve(ctx,[[10,hy-8],[13,hy+8],[11,hy+26],[6,hy+18],[7,hy]],shade(hair,-14),INK);
  // strand lines + warm rim so hair reads as hair, not a dark blob
  ctx.lineCap='round';
  for(const sx of [-1,1]){
    ctx.strokeStyle=shade(hair,38);ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(sx*9.5,hy-4);ctx.quadraticCurveTo(sx*12,hy+8,sx*10,hy+22);ctx.stroke();
    ctx.strokeStyle='rgba(0,0,0,0.35)';ctx.lineWidth=1.3;
    ctx.beginPath();ctx.moveTo(sx*7.5,hy-2);ctx.quadraticCurveTo(sx*9.5,hy+9,sx*8,hy+19);ctx.stroke();
  }
  ctx.strokeStyle='rgba(255,214,150,0.55)';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(11,hy-4);ctx.quadraticCurveTo(13.5,hy+8,11.5,hy+20);ctx.stroke();
}
// Fringe / front locks over the forehead, under hat or hood edge.
function hairFront(ctx,cls,hy){
  const hair={archer:'#6b4423',mage:'#8a3b26',cleric:'#2e2015'}[cls];
  if(!hair)return;
  const top=cls==='mage'?hy-7:cls==='archer'?hy-6:hy-10;
  curve(ctx,[[-10,top+3],[-8,top-2],[0,top-4],[8,top-2],[10,top+3],[6,top+6],[2,top+3],[-2,top+6],[-6,top+3]],
    grad(ctx,-10,0,10,0,[[0,shade(hair,26)],[1,shade(hair,-18)]]),INK);
  ctx.strokeStyle=shade(hair,44);ctx.lineWidth=1.4;ctx.lineCap='round';
  for(const fx of [-6,-2,2.5,6.5]){
    ctx.beginPath();ctx.moveTo(fx,top-1.5);ctx.quadraticCurveTo(fx+1,top+2,fx,top+5);ctx.stroke();}
  // side locks framing the cheeks
  for(const sx of [-1,1]){
    curve(ctx,[[sx*9.5,top+2],[sx*12,hy+4],[sx*10.5,hy+14],[sx*7.5,hy+8],[sx*8,hy]],
      sx>0?shade(hair,-12):hair,INK);
    ctx.strokeStyle=shade(hair,40);ctx.lineWidth=1.3;
    ctx.beginPath();ctx.moveTo(sx*10,hy);ctx.quadraticCurveTo(sx*11.5,hy+6,sx*10,hy+12);ctx.stroke();
  }
}

function headgear(ctx,cls,c,hy){
  if(cls==='knight'){
    curve(ctx,[[-11,hy+2],[-11,hy-8],[-5,hy-14],[5,hy-14],[11,hy-8],[11,hy+2]],grad(ctx,-11,0,11,0,[[0,'#e6edf5'],[0.55,'#aebdd2'],[1,'#7d8fa8']]),INK);
    poly(ctx,[[-11,hy+1],[11,hy+1],[10,hy+6],[-10,hy+6]],'#8d9db2',INK);
    curve(ctx,[[-4,hy-12],[0,hy-27],[8,hy-23],[5,hy-11]],'#e84d3d',INK); // plume
    curve(ctx,[[0,hy-27],[14,hy-21],[7,hy-11]],'#c0392b',INK);
    curve(ctx,[[2,hy-25],[16,hy-16],[8,hy-10]],'#96281b');
    ctx.strokeStyle='rgba(255,190,160,0.7)';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(1,hy-24);ctx.quadraticCurveTo(8,hy-21,12,hy-17);ctx.stroke();
    line(ctx,0,hy-13,0,hy+1,2,'#d9b45b');
    for(const x of [-8,8])cir(ctx,x,hy+3.5,1.4,'#d9b45b');
  }else if(cls==='archer'||cls==='rogue'){
    const col=cls==='archer'?shade(c.color,-30):shade(c.color,-8);
    curve(ctx,[[-12,hy+6],[-12,hy-6],[-5,hy-13],[6,hy-13],[12,hy-6],[12,hy+8],[7,hy+3],[-7,hy+3]],grad(ctx,-12,0,12,0,[[0,shade(col,26)],[1,shade(col,-24)]]),INK);
    curve(ctx,[[-12,hy+6],[-14,hy+16],[-6,hy+12]],shade(col,-18));
    curve(ctx,[[12,hy+6],[14,hy+16],[6,hy+12]],shade(col,-30));
    if(cls==='archer'){poly(ctx,[[7,hy-12],[19,hy-21],[13,hy-7]],'#57c7b8',INK);
      line(ctx,9,hy-11,16,hy-18,1.3,'#1e6b5e');cir(ctx,8,hy-11,2,'#d9b45b');}
    if(cls==='rogue')curve(ctx,[[-6,hy-12],[-17,hy-16],[-13,hy-4],[-7,hy-6]],shade(c.color,-20),INK);
    if(cls==='rogue'){poly(ctx,[[-9,hy+4],[9,hy+4],[8,hy+11],[-8,hy+11]],shade(c.color,30),INK);
      line(ctx,-9,hy+7,9,hy+7,1.2,'rgba(0,0,0,0.3)');}
  }else if(cls==='mage'){
    ell(ctx,0,hy-8,16,4.6,shade(c.color,-34));
    curve(ctx,[[-10,hy-9],[11,hy-9],[5,hy-30],[10,hy-38],[1,hy-24],[-4,hy-16]],grad(ctx,-10,0,11,0,[[0,shade(c.color,30)],[1,shade(c.color,-30)]]),INK);
    ctx.fillStyle=c.accent;ctx.fillRect(-10.5,hy-12,22,4);
    cir(ctx,7,hy-27,2,'#ffd94d');cir(ctx,-3,hy-18,1.5,'#ffd94d');
    ctx.strokeStyle='#ffd94d';ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(1,hy-21,4,0.7,5.2);ctx.stroke();
    cir(ctx,0,hy-10,2.4,'#ff9a3d');cir(ctx,-0.8,hy-10.8,0.9,'#fff2c8');
  }else if(cls==='cleric'){
    ctx.strokeStyle='rgba(255,217,77,0.35)';ctx.lineWidth=5;
    ctx.beginPath();ctx.ellipse(0,hy-16,9.5,3.2,0,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='rgba(255,230,150,0.95)';ctx.lineWidth=2.2;
    ctx.beginPath();ctx.ellipse(0,hy-16,9,3,0,0,Math.PI*2);ctx.stroke();
    curve(ctx,[[-11,hy-8],[-13,hy+10],[-8,hy+8],[-8,hy-4]],'rgba(255,250,238,0.85)',INK);
    curve(ctx,[[11,hy-8],[13,hy+10],[8,hy+8],[8,hy-4]],'rgba(232,227,213,0.85)',INK);
    ctx.strokeStyle='#d9b45b';ctx.lineWidth=3.4;
    ctx.beginPath();ctx.arc(0,hy-2,10.5,Math.PI*1.1,Math.PI*1.9);ctx.stroke();
    cir(ctx,0,hy-11.5,2.8,'#57c7b8');cir(ctx,-0.8,hy-12.5,1,'#d8fff6');
    for(const x of [-9,9])cir(ctx,x,hy-6,1.6,'#d9b45b');
  }else if(cls==='acolyte'){
    curve(ctx,[[-13,hy+10],[-13,hy-7],[-5,hy-14],[6,hy-14],[13,hy-7],[13,hy+12],[7,hy+4],[-7,hy+4]],grad(ctx,-13,0,13,0,[[0,shade(c.color,24)],[1,shade(c.color,-28)]]),INK);
    cir(ctx,0,hy+3,8.5,'#241736');
    poly(ctx,[[-8,hy-11],[-13,hy-20],[-4,hy-13]],'#d8cfc0',INK);
    poly(ctx,[[8,hy-11],[13,hy-20],[4,hy-13]],'#c8bca8',INK);
    cir(ctx,0,hy-12.5,2.6,'#e07bff');cir(ctx,0,hy-12.5,1.1,'#2b1038');
  }else if(cls==='goblin'||cls==='warg'){
    curve(ctx,[[-8,hy-3],[-23,hy-13],[-20,hy-2],[-9,hy+5]],c.skin,INK);
    curve(ctx,[[8,hy-3],[23,hy-13],[20,hy-2],[9,hy+5]],shade(c.skin,-16),INK);
    curve(ctx,[[-11,hy-3],[-19,hy-9],[-11,hy+2]],'#d88a7a');
    curve(ctx,[[11,hy-3],[19,hy-9],[11,hy+2]],'#c47464');
    poly(ctx,[[-5,hy-10],[0,hy-17],[5,hy-10]],'#2c2c34',INK);
    ctx.strokeStyle='#ffd94d';ctx.lineWidth=1.8;
    ctx.beginPath();ctx.arc(-19,hy-4,2.6,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.arc(19,hy-4,2.6,0,Math.PI*2);ctx.stroke();
  }else if(cls==='orc'){
    curve(ctx,[[-9,hy-4],[-17,hy-14],[-8,hy+3]],c.skin,INK);
    curve(ctx,[[9,hy-4],[17,hy-14],[8,hy+3]],shade(c.skin,-16),INK);
    poly(ctx,[[-10,hy-12],[10,hy-12],[9,hy-7],[-9,hy-7]],'#3a3a42',INK);
    for(const x of [-6,0,6])cir(ctx,x,hy-9.5,1.5,'#c8cfd8');
    curve(ctx,[[-8,hy-11],[-4,hy-22],[0,hy-12]],'#1e2b1a',INK);
    curve(ctx,[[-1,hy-12],[3,hy-23],[6,hy-12]],'#24361f',INK);
    curve(ctx,[[4,hy-12],[8,hy-20],[9,hy-11]],'#1e2b1a');
  }else if(cls==='ogre'){
    curve(ctx,[[-10,hy-3],[-19,hy-12],[-8,hy+4]],c.skin,INK);
    curve(ctx,[[10,hy-3],[19,hy-12],[8,hy+4]],shade(c.skin,-16),INK);
    for(let i=-2;i<=2;i++){
      poly(ctx,[[i*5-2.6,hy-10],[i*5+2.6,hy-10],[i*5,hy-20]],'#e8e0c8',INK);
      cir(ctx,i*5,hy-11,1.9,['#e84d3d','#57c7b8','#ffd94d','#e07bff','#57c7b8'][i+2]);}
  }
}

function face(ctx,cls,c,hy){
  const dark='#2b2118';
  if(cls==='skeleton'){
    ell(ctx,-4.2,hy,3.2,3.8,'#1c2026');ell(ctx,4.2,hy,3.2,3.8,'#1c2026');
    cir(ctx,-4.2,hy,1.3,'#ff5a4d');cir(ctx,4.2,hy,1.3,'#ff5a4d');
    poly(ctx,[[-1.8,hy+4],[1.8,hy+4],[0,hy+7.5]],'#1c2026');
    ctx.strokeStyle='#8a9098';ctx.lineWidth=1.2;
    for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*2.8,hy+8.5);ctx.lineTo(i*2.8,hy+12);ctx.stroke();}
    line(ctx,-6,hy+8.5,6,hy+8.5,1.2,'#8a9098');
    return;
  }
  if(cls==='acolyte'){cir(ctx,-3.8,hy+2,2.1,'#e07bff');cir(ctx,3.8,hy+2,2.1,'#e07bff');
    cir(ctx,-3.2,hy+1.4,0.7,'#fff');cir(ctx,4.4,hy+1.4,0.7,'#fff');
    line(ctx,-2.4,hy+8.2,2.4,hy+8.2,1.5,'rgba(224,123,255,0.8)');return;}
  if(cls==='knight'){
    poly(ctx,[[-7.5,hy-2],[7.5,hy-2],[6.5,hy+2],[-6.5,hy+2]],'#1c2531');
    ell(ctx,-3.4,hy,1.9,1.25,'#dff2ff');ell(ctx,3.4,hy,1.9,1.25,'#dff2ff');
    cir(ctx,-3.4,hy,0.55,'#fff');cir(ctx,3.4,hy,0.55,'#fff');
    line(ctx,0,hy+2,0,hy+8,1.6,'#7d8fa8');
    for(const gx of [-4.4,-2.2,2.2,4.4])line(ctx,gx,hy+4.5,gx,hy+7.5,1.2,'#5d6d82');
    return;
  }
  const foe=['goblin','orc','ogre','warg'].includes(cls);
  const iris=foe?'#c0392b':(cls==='mage'?'#7a3b8a':cls==='cleric'?'#6b4423':'#33526e');
  // painterly face modelling: warm key left, cool jaw shadow right, chin light
  ell(ctx,-4.5,hy-3,4.8,5.4,'rgba(255,240,214,0.42)');
  ell(ctx,7.2,hy+4,3.4,5.4,'rgba(90,60,90,0.18)');
  ell(ctx,0,hy+9.6,3.2,1.7,'rgba(255,240,214,0.30)');
  for(const sx of [-1,1]){
    if(foe)cir(ctx,sx*3.9,hy,3.6,'rgba(255,80,50,0.30)');
    ell(ctx,sx*3.9,hy,2.35,2.8,'#fff8ee');
    cir(ctx,sx*3.9,hy+0.25,1.45,iris);cir(ctx,sx*3.9,hy+0.25,0.72,dark);
    cir(ctx,sx*3.9-0.55,hy-0.45,0.55,'#fff');
    cir(ctx,sx*3.9+0.6,hy+1.15,0.32,'rgba(255,255,255,0.75)');
    ctx.strokeStyle=dark;ctx.lineWidth=1.35;ctx.lineCap='round';
    ctx.beginPath();ctx.arc(sx*3.9,hy-0.4,2.45,Math.PI*1.06,Math.PI*1.94);ctx.stroke();
    ctx.lineWidth=1.2;
    ctx.beginPath();ctx.arc(sx*3.9,hy+0.7,2.3,Math.PI*0.18,Math.PI*0.82);ctx.stroke();
    // brows: determined heroes, angry foes
    if(foe)line(ctx,sx*6.4,hy-4.6,sx*1.8,hy-2.6,2.1,dark);
    else line(ctx,sx*6.2,hy-3.8,sx*1.9,hy-3.1,1.7,'rgba(60,40,24,0.85)');
  }
  line(ctx,0.4,hy+1.5,1.3,hy+4.2,1.3,'rgba(130,80,50,0.6)'); // nose
  if(foe){
    ell(ctx,0,hy+7.6,6.6,3.8,shade(c.skin,-30));
    poly(ctx,[[-5.2,hy+9.4],[-2.8,hy+9.4],[-4.2,hy+4.6]],'#f4ecd8',INK);
    poly(ctx,[[2.8,hy+9.4],[5.2,hy+9.4],[4.2,hy+4.6]],'#f4ecd8',INK);
    line(ctx,-4,hy+7.8,4,hy+7.8,1.6,'#3a2418');
  }else if(cls!=='rogue'){
    ctx.strokeStyle='#8a4a3a';ctx.lineWidth=1.7;
    ctx.beginPath();ctx.arc(0,hy+5,2.9,0.4,Math.PI-0.4);ctx.stroke();
    ell(ctx,-6.8,hy+4.2,2.5,1.6,'rgba(255,140,120,0.4)');
    ell(ctx,6.8,hy+4.2,2.5,1.6,'rgba(255,140,120,0.4)');
  }
  if(['mage','cleric','archer'].includes(cls))
    ell(ctx,0,hy+7.1,1.7,0.8,'rgba(196,100,95,0.55)');
  if(foe){ // warpaint stripes + (orc/ogre) nose ring
    const wp=cls==='goblin'?'rgba(192,57,43,0.55)':cls==='orc'?'rgba(30,43,26,0.6)':'rgba(160,50,40,0.6)';
    for(const sx of [-1,1]){line(ctx,sx*8.6,hy+1.5,sx*5.6,hy+4.6,2.2,wp);
      line(ctx,sx*8.2,hy-1.6,sx*5.8,hy+1.2,1.7,wp);}
    if(cls!=='goblin'&&cls!=='warg'){ctx.strokeStyle='#ffd94d';ctx.lineWidth=1.9;
      ctx.beginPath();ctx.arc(1.6,hy+5.6,2.5,0.15,Math.PI*1.25);ctx.stroke();}
    if(cls==='ogre')ell(ctx,0,hy+11.4,4.4,1.9,shade(c.skin,-34)); // heavy jaw
  }
}

function torsoDetail(ctx,cls,c,bw,sy){
  ell(ctx,0,sy+1.5,7.5,3,'rgba(30,18,10,0.28)'); // chin shadow grounds the head
  // cloth folds + side shade + rim
  poly(ctx,[[bw-6,sy],[bw-2,sy-1],[bw,14],[bw-5,14]],'rgba(0,0,0,0.20)');
  poly(ctx,[[-bw+2,sy-1],[-bw+6,sy],[-bw+5,14],[-bw,14]],'rgba(255,255,255,0.22)');
  ctx.strokeStyle='rgba(0,0,0,0.20)';ctx.lineWidth=1.4;
  for(const fx of [-8,-3.5,3.5,8]){ctx.beginPath();ctx.moveTo(fx,sy+5);ctx.quadraticCurveTo(fx+1.8,2,fx,13);ctx.stroke();}
  // lit fold ridges beside each shadow fold + stitched trim + worn scratches
  ctx.strokeStyle='rgba(255,244,214,0.34)';ctx.lineWidth=1.5;ctx.lineCap='round';
  for(const fx of [-9.6,-5.1,1.9,6.4]){ctx.beginPath();ctx.moveTo(fx,sy+5);ctx.quadraticCurveTo(fx+1.8,2,fx,12.4);ctx.stroke();}
  ctx.strokeStyle=c.accent;ctx.lineWidth=1.5;ctx.setLineDash([2.6,2.2]);
  ctx.beginPath();ctx.moveTo(-bw+4,sy+2.2);ctx.quadraticCurveTo(0,sy+5,bw-4,sy+2.2);ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle='rgba(255,255,255,0.4)';ctx.lineWidth=1.1;
  line(ctx,-6,4,-3.4,6.4,1.1,'rgba(255,255,255,0.4)');
  line(ctx,5.5,-1,8,1.2,1.1,'rgba(255,255,255,0.32)');
  if(cls==='knight'){
    curve(ctx,[[-bw+3,sy+1],[bw-3,sy+1],[bw-5,7],[0,11],[-bw+5,7]],grad(ctx,-bw,0,bw,0,[[0,'#eef3f9'],[0.5,'#aebdd2'],[1,'#7d8fa8']]),INK);
    line(ctx,0,sy+2,0,9,1.6,'rgba(90,110,135,0.7)');
    poly(ctx,[[0,sy+3],[4.4,sy+8],[0,4],[-4.4,sy+8]],c.accent,INK);
cir(ctx,0,sy+6.2,1.7,'#fff2c8');
    for(const sx of [-1,1]){ // layered pauldrons
      ell(ctx,sx*(bw-1),sy+2,7.5,5.6,'#c3ccd8');ell(ctx,sx*(bw-3),sy,4.6,3,'#f2f6fb');
      ctx.strokeStyle='#7d8fa8';ctx.lineWidth=1.3;
      ctx.beginPath();ctx.ellipse(sx*(bw-1),sy+3.4,7,4.8,0,0.15,Math.PI-0.15);ctx.stroke();
      cir(ctx,sx*(bw-6),sy+5,1.4,'#ffd94d');}
  }
  if(cls==='archer'){
    limb(ctx,-9,sy+2,9,11,4.2,'#6b4a2a');cir(ctx,0,sy+6.5,2.8,'#d9b45b');
    for(const sx of [-1,1])ell(ctx,sx*(bw-2),sy+3,6,4.4,shade(c.color,-22));
    poly(ctx,[[-6,sy+1],[6,sy+1],[0,sy+9]],shade(c.color,34));
    curve(ctx,[[-3.4,sy+9],[3.8,sy+3.4],[3,sy+10.4],[-2,sy+11]],'#57c7b8',INK);
    line(ctx,-2.4,sy+9.6,3,sy+4.6,1.2,'#1e6b5e');
  }
  if(cls==='mage'){
    for(const [x,y] of [[-7,0],[6,6],[-2,12]]){
      ctx.fillStyle='#ffd94d';ctx.beginPath();
      ctx.moveTo(x,y-3.6);ctx.lineTo(x+1.4,y-0.9);ctx.lineTo(x+3.6,y);ctx.lineTo(x+1.4,y+1.2);
      ctx.lineTo(x,y+3.6);ctx.lineTo(x-1.4,y+1.2);ctx.lineTo(x-3.6,y);ctx.lineTo(x-1.4,y-0.9);ctx.closePath();ctx.fill();}
    ctx.fillStyle='#4a2a63';ctx.fillRect(-bw-3,5,10,13);
    ctx.fillStyle='#f4ecd8';ctx.fillRect(-bw-1,7,6,9);cir(ctx,-bw+2,11.5,1.9,'#ffd94d');
    ctx.strokeStyle=INK;ctx.lineWidth=1.2;ctx.strokeRect(-bw-3,5,10,13);
    curve(ctx,[[-3.6,10],[0,1.5],[4,10],[0,7.6]],'#ff9a3d',INK);
    curve(ctx,[[-1.8,9.6],[0,5],[2,9.6],[0,8]],'#ffd94d');
  }
  if(cls==='cleric'){
    cir(ctx,0,sy+8,4.8,'#ffd94d');
    ctx.strokeStyle='#e8a33d';ctx.lineWidth=1.9;
    for(let i=0;i<8;i++){const a=i*Math.PI/4;
      line(ctx,Math.cos(a)*5.8,sy+8+Math.sin(a)*5.8,Math.cos(a)*8.2,sy+8+Math.sin(a)*8.2,1.9,'#e8a33d');}
    cir(ctx,0,sy+8,2,'#fff4dc');
    poly(ctx,[[-bw+3,sy],[bw-3,sy],[0,sy+6]],'rgba(217,180,91,0.35)');
    limb(ctx,-8,sy+1,-2.5,12,4,'#d9b45b');limb(ctx,8,sy+1,2.5,12,4,'#c49a3d');
    cir(ctx,-4.6,8,1.5,'#fff4dc');cir(ctx,4.6,8,1.5,'#fff4dc');
  }
  if(cls==='rogue'){
    limb(ctx,-10,sy+3,10,9,3.4,'#232a36');
    limb(ctx,9,sy+1,-8,12,4.6,c.accent);
    for(const kx of [-5,0,5])poly(ctx,[[kx-1.4,sy+7],[kx+1.4,sy+7],[kx,sy+12]],'#dfe7f0',INK);
    for(const px of [-8,0,8]){ctx.fillStyle='#2c2c34';ctx.fillRect(px-2.8,13,5.6,6.4);
      ctx.fillStyle=c.accent;ctx.fillRect(px-2.8,13,5.6,1.8);}
  }
  if(cls==='acolyte'){
    ctx.strokeStyle='rgba(224,123,255,0.9)';ctx.lineWidth=1.7;
    for(const [x,y] of [[-7,2],[7,2],[0,11]]){
      ctx.beginPath();ctx.moveTo(x-2.8,y);ctx.lineTo(x,y-3.8);ctx.lineTo(x+2.8,y);ctx.lineTo(x,y+3.8);ctx.closePath();ctx.stroke();}
    ell(ctx,0,sy+8,6.4,4,'#f0e6ff');cir(ctx,0,sy+8,3.1,'#e07bff');
    cir(ctx,0,sy+8,1.5,'#2b1038');cir(ctx,-1,sy+7,0.8,'#fff');
  }
  if(['goblin','orc','ogre'].includes(cls)){
    line(ctx,-7.5,-39,-3.5,-31,1.5,'rgba(30,40,20,0.55)'); // scar
    ctx.strokeStyle='#ffd94d';ctx.lineWidth=1.7;
    ctx.beginPath();ctx.arc(10.5,-29,2.5,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#5d4326';ctx.fillRect(-bw+1,sy+5,8.5,4.6);
    ctx.fillStyle='#c8cfd8';ctx.fillRect(-bw+3.6,sy+5,2.8,4.6);
    // muscle modelling: pec shadow, ab lines, warts, knuckle-dark skin patches
    ell(ctx,-5.5,sy+6,4.6,3.4,'rgba(255,255,220,0.20)');
    ell(ctx,6,sy+7,4.2,3.2,'rgba(20,40,16,0.24)');
    ctx.strokeStyle='rgba(24,48,20,0.5)';ctx.lineWidth=1.4;
    for(const ay of [4,7.5]){ctx.beginPath();ctx.moveTo(-4,ay);ctx.quadraticCurveTo(0,ay+1.6,4,ay);ctx.stroke();}
    for(const [wx,wy] of [[-8,1],[8.5,3],[-3,9]])cir(ctx,wx,wy,1.15,'rgba(40,70,30,0.65)');
    // chest straps / fur
    limb(ctx,-9,sy+2,9,11,3.8,'#4a3319');
    for(let i=0;i<5;i++)poly(ctx,[[-10+i*5,sy+1],[-7+i*5,sy+1],[-8.5+i*5,sy-3.5]],'#3a2c1c');
    if(cls==='goblin')for(let i=0;i<5;i++){const bx=-7+i*3.5,by=sy+7+Math.sin(i/4*Math.PI)*2.6;
      ell(ctx,bx,by,1.7,2.4,'#f4ecd8');cir(ctx,bx,by-2.2,1,'#d8cfb8');}
    if(cls==='orc'){curve(ctx,[[-bw+3,sy+2],[-2,sy+2],[-4,11],[-bw+5,11]],
      grad(ctx,-bw,0,0,0,[[0,'#dbe5f0'],[1,'#7d8fa8']]),INK);
      cir(ctx,-bw+7,sy+5,1.6,'#ffd94d');line(ctx,-bw+4,8,-5,8,1.4,'rgba(70,90,115,0.7)');}
  }
  if(cls==='ogre'){
    ctx.strokeStyle='rgba(120,34,34,0.8)';ctx.lineWidth=2.1;
    for(const sx of [-1,1]){
      ctx.beginPath();ctx.arc(sx*10,sy+7,4.6,0.4,Math.PI*1.5);ctx.stroke();
      line(ctx,sx*6,2,sx*12,8,2.1,'rgba(120,34,34,0.8)');}
    cir(ctx,0,11.8,5,'#e8e0c8');cir(ctx,-1.8,11.2,1.35,'#2b2118');cir(ctx,1.8,11.2,1.35,'#2b2118');
    poly(ctx,[[-2.4,15.4],[2.4,15.4],[1.4,18.4],[-1.4,18.4]],'#d8cfb8',INK);
  }
  if(cls==='skeleton'){
    ctx.strokeStyle='rgba(90,96,104,0.85)';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.moveTo(3.4,-42);ctx.lineTo(6,-37);ctx.lineTo(4.2,-33);ctx.stroke();
    ctx.beginPath();ctx.moveTo(-5,-40);ctx.lineTo(-7,-35);ctx.lineTo(-5.4,-31);ctx.stroke();
    ell(ctx,0,-24,7.5,4.5,'rgba(70,80,95,0.30)');
  }
}

function drawWarg(ctx,c,time){
  const bob=Math.sin(time*5)*1.1;
  // tail, legs with paws/claws
  curve(ctx,[[-24,-10+bob],[-38,-20+bob],[-34,-6+bob],[-24,-2+bob]],'#453c34',INK);
  for(const [lx,ph] of [[-17,0],[-8,1],[13,1],[21,0]]){
    const sw=Math.sin(time*6+ph*Math.PI)*3;
    limb(ctx,lx,3,lx+sw,23,6.4,'#5d5148');
    limb(ctx,lx+sw*0.5,13,lx+sw,23,5,'#4d443c');
    ell(ctx,lx+sw+2.5,24.5,5.4,3,'#3a332c');
    for(let i=0;i<3;i++)line(ctx,lx+sw+5,23+i*1.6,lx+sw+8,23.6+i*1.6,1.1,'#d8d2c4');
  }
  // shaggy body with layered fur
  curve(ctx,[[-27,-6+bob],[-20,-17+bob],[8,-19+bob],[27,-10+bob],[26,4+bob],[0,9+bob],[-24,5+bob]],
    grad(ctx,0,-19,0,9,[[0,'#7d6c5b'],[1,'#4d443c']]),INK);
  for(let i=0;i<7;i++)poly(ctx,[[-22+i*7,-14+bob],[-16+i*7,-14+bob],[-19+i*7,-23+bob]],'#3f372f');
  for(let i=0;i<6;i++)line(ctx,-20+i*8,-6+bob,-16+i*8,2+bob,1.6,'rgba(40,34,28,0.5)');
  ctx.strokeStyle='rgba(255,226,180,0.4)';ctx.lineWidth=1.5;ctx.lineCap='round';
  for(let i=0;i<6;i++){ctx.beginPath();ctx.moveTo(-21+i*8,-11+bob);ctx.quadraticCurveTo(-17+i*8,-6+bob,-18+i*8,-1+bob);ctx.stroke();}
  for(let i=0;i<5;i++)poly(ctx,[[-20+i*9,4+bob],[-14+i*9,4+bob],[-17+i*9,10+bob]],'#3f372f');
  ell(ctx,4,2+bob,18,7,'rgba(255,240,220,0.16)');
  // saddle
  curve(ctx,[[-13,-14+bob],[9,-14+bob],[11,-4+bob],[-11,-4+bob]],'#7a2e2e',INK);
  ctx.strokeStyle='#d9b45b';ctx.lineWidth=1.6;ctx.strokeRect(-11,-13+bob,18,7);
  // wolf head: muzzle, ears, eye, fangs, scar
  curve(ctx,[[18,-20+bob],[31,-22+bob],[38,-13+bob],[32,-3+bob],[19,-4+bob]],'#6b5d4f',INK);
  curve(ctx,[[33,-15+bob],[49,-9+bob],[34,-3+bob]],'#85735f',INK);
  cir(ctx,47,-9.5+bob,3.1,'#241c16');cir(ctx,46,-10.5+bob,1,'#8a7a68');
  poly(ctx,[[20,-20+bob],[27,-21+bob],[23,-32+bob]],'#453c34',INK);
  poly(ctx,[[29,-21+bob],[35,-20+bob],[33,-30+bob]],'#55483c',INK);
  ell(ctx,30,-14+bob,3,2.3,'#ffb03d');line(ctx,24,-10+bob,31,-6+bob,2.2,'rgba(192,57,43,0.85)');cir(ctx,30,-14+bob,1,'#241c16');
  line(ctx,26,-18+bob,33,-16+bob,2,'#2b2118');
  poly(ctx,[[39,-6+bob],[42.5,-6+bob],[40.8,1+bob]],'#f4ecd8',INK);
  poly(ctx,[[43,-6.5+bob],[45.5,-6.5+bob],[44.2,-1+bob]],'#e8e0c8');
  line(ctx,22,-8+bob,28,-4+bob,1.4,'rgba(180,90,80,0.8)');
  // rider goblin, detailed
  ctx.save();ctx.translate(-2,-19+bob);ctx.scale(0.78,0.78);
  limb(ctx,-5,10,-11,20,6,shade(c.color,-20));limb(ctx,6,10,12,19,6,shade(c.color,-20));
  curve(ctx,[[-10,13],[10,13],[8,-7],[-8,-7]],grad(ctx,-10,0,10,0,[[0,shade(c.accent,24)],[1,shade(c.accent,-26)]]),INK);
  limb(ctx,-8,-3,8,9,3.4,'#4a3319');
  cir(ctx,0,-17,10.5,c.skin);
  ctx.strokeStyle=INK;ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(0,-17,10.5,0.2,Math.PI-0.2);ctx.stroke();
  curve(ctx,[[-8,-20],[-21,-28],[-18,-16],[-8,-13]],c.skin,INK);
  curve(ctx,[[8,-20],[21,-28],[18,-16],[8,-13]],shade(c.skin,-16),INK);
  for(const sx of [-1,1]){ell(ctx,sx*3.6,-17,1.9,2.2,'#fff8ee');cir(ctx,sx*3.6,-16.8,1.1,'#c0392b');
    line(ctx,sx*5.8,-21,sx*1.8,-19.4,1.9,'#2b2118');}
  ell(ctx,0,-11.5,5.4,3,shade(c.skin,-28));
  poly(ctx,[[-4,-10.2],[-2,-10.2],[-3.2,-14.4]],'#f4ecd8');
  poly(ctx,[[2,-10.2],[4,-10.2],[3.2,-14.4]],'#f4ecd8');
  limb(ctx,7,-3,15,5,6,c.skin);cir(ctx,15,5,3.6,c.skin);
  weapon(ctx,'spear',15,5,c.accent,time);
  ctx.restore();
}


// ---- Pose system: figures stand like people mid-battle, not chess pieces.
// Deterministic per unit (id + class) so duplicates differ, screenshots stable.
export function poseFor(unit){
  let h = (unit.id * 2654435761) >>> 0;
  for (const ch of unit.cls) h = ((h ^ ch.charCodeAt(0)) * 16777619) >>> 0;
  const r = (n) => ((h >> n) & 255) / 255; // 0..1 slices of the hash
  const bias = {
    knight:  { lean:-0.03,  stance:4.0, arm:-6,  wrot:-0.20, crouch:0.6, scale:1.05 },
    archer:  { lean:0.065,  stance:5.0, arm:-11, wrot:0.16,  crouch:1.8, scale:1.01 },
    mage:    { lean:-0.05,  stance:2.2, arm:-16, wrot:-0.10, crouch:0,   scale:1.02 },
    cleric:  { lean:-0.035, stance:2.8, arm:-14, wrot:-0.26, crouch:0,   scale:1.02 },
    rogue:   { lean:0.115,  stance:5.4, arm:5,   wrot:0.42,  crouch:5.0, scale:0.99 },
    goblin:  { lean:0.13,   stance:5.2, arm:4,   wrot:0.46,  crouch:5.4, scale:0.96 },
    orc:     { lean:0.075,  stance:5.6, arm:-10, wrot:-0.42, crouch:2.8, scale:1.07 },
    skeleton:{ lean:0.035,  stance:3.6, arm:-7,  wrot:0.08,  crouch:1.4, scale:1.0 },
    acolyte: { lean:-0.06,  stance:2.4, arm:-17, wrot:0.08,  crouch:0.8, scale:1.02 },
    warg:    { lean:0.02,   stance:0,   arm:0,   wrot:0,     crouch:0,   scale:1.02 },
    ogre:    { lean:0.07,   stance:6.0, arm:-12, wrot:-0.50, crouch:3.2, scale:1.06 },
  }[unit.cls] || { lean:0, stance:3, arm:0, wrot:0, crouch:0, scale:1 };
  return {
    dx: (r(0) - 0.5) * 10,              // restrained offset: organic, without crowding neighbours
    dy: (r(8) - 0.5) * 5,
    scale: bias.scale * (0.97 + r(16) * 0.07),
    lean: bias.lean * 1.6 + (r(3) - 0.5) * 0.11,
    stance: bias.stance + r(11) * 1.8,
    frontFoot: (r(19) - 0.5) * 8,       // one foot stepped toward the foe
    arm: bias.arm + (r(5) - 0.5) * 14,
    armOut: (r(13) - 0.5) * 5,
    backArm: (r(21) - 0.5) * 9,
    wrot: bias.wrot + (r(7) - 0.5) * 0.70,
    crouch: bias.crouch + r(17) * 1.6,
    headTilt: (r(23) - 0.5) * 0.26,
    turn: 0.88 + r(1) * 0.18,           // 3/4 turn, not flat frontal
    sway: 0.6 + r(9) * 1.1,
    breath: 0.7 + r(15) * 0.9,
  };
}
const STILL_POSE = { dx:0, dy:0, scale:1, lean:0, stance:2.6, frontFoot:0, arm:-2,
  armOut:0, backArm:0, wrot:0, crouch:0, headTilt:0, turn:1, sway:0.4, breath:0.4 };

export function drawUnit(ctx,unit,cx,cy,s,time,opts={}){
  const c=CLASSES[unit.cls];
  const boss=c.boss?1.62:1;
  const pose=opts.still?STILL_POSE:(opts.pose||poseFor(unit));
  const bob=opts.still?0:Math.sin(time*3.2+unit.id*1.7)*1.4*pose.breath;
  ctx.save();ctx.translate(cx,cy);
  ctx.scale(s*boss*0.99*pose.turn*(unit.facing||1),s*boss*1.17);
  // lean around the feet so the figure has weight and intent
  ctx.translate(0,28);ctx.rotate(pose.lean*(opts.still?0:1));ctx.translate(0,-28);
  ctx.globalAlpha=unit.alpha===undefined?1:unit.alpha;
  ctx.shadowColor='rgba(24,18,10,0)';ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  ell(ctx,2,28.5,19,5.2,'rgba(10,18,12,0.42)');ell(ctx,7,27.4,9,2.6,'rgba(255,226,160,0.12)');
  if(unit.cls==='warg'){ctx.scale(1.14,1.14);drawWarg(ctx,c,time+unit.id);ctx.restore();return;}

  const bulky=unit.cls==='orc'||unit.cls==='ogre';
  const bw={knight:15.5,archer:13.2,mage:13.8,cleric:13.8,rogue:12.8,goblin:12.4,
    orc:18,skeleton:12.8,acolyte:13.8,ogre:18.6}[unit.cls]||14.5;
  const hy=-36+bob+pose.crouch, sy=-21+bob+pose.crouch*0.72; // head centre / shoulders: taller figure
  const robe=['mage','cleric','acolyte'].includes(unit.cls);

  // cape with folds
  if(['knight','mage','acolyte','cleric'].includes(unit.cls)){
    const capeSway=opts.still?0:Math.sin(time*2.1+unit.id*2.3)*3.2*pose.sway;
    curve(ctx,[[-bw+2,sy],[bw-2,sy],[bw+6+capeSway,25],[capeSway*0.7,21],[-bw-6+capeSway,25]],
      grad(ctx,-bw,0,bw,0,[[0,shade(c.color,-30)],[1,shade(c.color,-58)]]),INK);
    ctx.strokeStyle='rgba(0,0,0,0.25)';ctx.lineWidth=1.4;
    for(const fx of [-8,0,8]){ctx.beginPath();ctx.moveTo(fx,sy+3);ctx.quadraticCurveTo(fx*1.4,10,fx*1.5,23);ctx.stroke();}
    ctx.strokeStyle='rgba(255,230,180,0.38)';ctx.lineWidth=1.2;
    for(const fx of [-4,4]){ctx.beginPath();ctx.moveTo(fx,sy+4);ctx.quadraticCurveTo(fx*1.35,11,fx*1.45,22);ctx.stroke();}
    ctx.strokeStyle=c.accent;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(-bw-4+capeSway,24);ctx.quadraticCurveTo(capeSway*0.7,27,bw+4+capeSway,24);ctx.stroke();
  }
  hairBack(ctx,unit.cls,c,hy);
  { // wind-blown sash ribbon sweeping behind the figure (alive, not a pawn)
    const rw=opts.still?0:Math.sin(time*3.4+unit.id*2.1)*3.4*pose.sway;
    curve(ctx,[[-bw+3,sy+6],[-bw-13,sy+11+rw],[-bw-19,17+rw],[-bw-7,15],[-bw+2,13]],
      grad(ctx,-bw-19,0,-bw+3,0,[[0,shade(c.accent,-26)],[1,c.accent]]),INK);
    curve(ctx,[[-bw-8,sy+10+rw*0.7],[-bw-16,15+rw],[-bw-8,14]],
      'rgba(255,244,214,0.5)');
    ctx.strokeStyle='rgba(255,232,178,0.75)';ctx.lineWidth=1.6;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-bw+2,sy+7);ctx.quadraticCurveTo(-bw-11,sy+11+rw,-bw-17,16+rw);ctx.stroke();
  }
  // legs: trousers, knee, boots with shine
  const step=opts.moving?Math.sin(time*14)*5:0;
  for(const [sx,st] of [[-1,step],[1,-step]]){
    const fx=sx*(6.5+pose.stance)+st, fy=26+(sx>0?pose.frontFoot:-pose.frontFoot*0.7);
    const kneeX=sx*(5.5+pose.stance*0.55)+st*0.7, kneeY=18+Math.abs(pose.frontFoot)*0.35;
    limb(ctx,sx*5,10,kneeX,kneeY,8.6,shade(c.color,-36));
    limb(ctx,kneeX,kneeY,fx,fy,7,shade(c.color,-48));
    curve(ctx,[[fx-4.5,fy],[fx+5.5,fy],[fx+6.5,fy+3],[fx-4,fy+3]],'#3f2d1c',INK);
    ell(ctx,fx+1,fy+1,3,1.1,'rgba(255,230,190,0.35)');
    // boot cuff, toe cap, sole line, strap buckle
    ctx.fillStyle='#5d4326';ctx.fillRect(fx-4.2,fy-3.4,9.4,3);
    ctx.strokeStyle=INK;ctx.lineWidth=1.1;ctx.strokeRect(fx-4.2,fy-3.4,9.4,3);
    line(ctx,fx+3.4,fy-0.4,fx+3.4,fy+2.8,1.3,'rgba(255,220,170,0.5)');
    line(ctx,fx-4,fy+3,fx+6.5,fy+3,1.6,'#241809');
    cir(ctx,fx+0.6,fy-1.9,1.15,'#d9b45b');
  }
  if(robe){ // long robe skirt over legs
    curve(ctx,[[-bw-3,26],[bw+3,26],[bw-3,sy],[-bw+3,sy]],
      grad(ctx,-bw,0,bw,0,[[0,shade(c.color,26)],[0.55,c.color],[1,shade(c.color,-30)]]),INK);
    ctx.strokeStyle='rgba(0,0,0,0.20)';ctx.lineWidth=1.5;
    for(const fx of [-10,-4,4,10]){ctx.beginPath();ctx.moveTo(fx,sy+8);ctx.quadraticCurveTo(fx*1.25,12,fx*1.35,25);ctx.stroke();}
    ctx.strokeStyle=c.accent;ctx.lineWidth=2.4;
    ctx.beginPath();ctx.moveTo(-bw-2,24.5);ctx.quadraticCurveTo(0,27.5,bw+2,24.5);ctx.stroke();
  }else if(unit.cls==='skeleton'){
    curve(ctx,[[-bw,15],[bw,15],[bw-3,sy],[-bw+3,sy]],'#39414c',INK);
    ctx.strokeStyle='#f6f8f2';ctx.lineWidth=3;
    for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(0,sy+5+i*5,9.5-i*1.2,0.25,Math.PI-0.25);ctx.stroke();}
    limb(ctx,0,sy+1,0,14,3.4,'#f6f8f2');cir(ctx,0,sy+6,2.2,'#ff5a4d');cir(ctx,-0.7,sy+5.2,0.8,'#ffd8d0');
    for(const sx of [-1,1])ell(ctx,sx*(bw-2),sy+3,5.6,4.2,'#565f6c');
  }else{
    curve(ctx,[[-bw,14],[bw,14],[bw-3,sy],[-bw+3,sy]],
      grad(ctx,-bw,0,bw,0,[[0,shade(c.color,28)],[0.55,c.color],[1,shade(c.color,-30)]]),INK);
    if(bulky){ell(ctx,0,6+bob,bw-5,9,shade(c.skin,10));
      ell(ctx,-4,2+bob,5,3.4,'rgba(255,255,255,0.20)');
      line(ctx,0,-2+bob,0,12+bob,1.6,'rgba(40,60,30,0.4)');}
    // skirt of tunic / faulds
    for(let i=-2;i<=2;i++)poly(ctx,[[i*6-3,13],[i*6+3,13],[i*6+2,19],[i*6-2,19]],
      shade(c.color,i%2?-24:-12),INK);
  }
  // belt
  ctx.fillStyle='#4a3319';ctx.fillRect(-bw+2,10.5,(bw-2)*2,4.4);
  ctx.fillStyle=c.accent;ctx.fillRect(-3.2,10.5,6.4,4.4);
  ctx.strokeStyle=INK;ctx.lineWidth=1.1;ctx.strokeRect(-3.2,10.5,6.4,4.4);
  if(unit.cls==='archer'){ // quiver
    ctx.save();ctx.rotate(0.5);
    curve(ctx,[[-17,sy-2],[-10,sy-2],[-11,sy+17],[-16,sy+17]],'#7a4f26',INK);
    for(const dx of [-15,-12.5]){limb(ctx,dx,sy-2,dx-1.5,sy-11,1.9,'#c8cfd8');
      poly(ctx,[[dx-3.5,sy-11],[dx+0.5,sy-11],[dx-1.5,sy-7]],'#c0392b');}
    ctx.restore();
  }
  if(unit.cls==='rogue') // flowing scarf
    curve(ctx,[[-7,sy+1],[-25,sy+6+Math.sin(time*4)*2.4],[-23,sy+13],[-8,sy+9]],c.accent,INK);

  // back arm with sleeve + hand
  const bax=-bw-4-pose.backArm*0.4, bay=sy+16+pose.backArm;
  limb(ctx,-bw+3,sy+4,bax,bay,9,shade(c.color,-26));
  limb(ctx,-bw-2,sy+11+pose.backArm*0.6,bax,bay,5.6,c.skin);
  // gloved back hand with cuff + finger separations
  cir(ctx,bax,bay+1.5,4.1,shade(c.color,-34));
  cir(ctx,bax-0.8,bay+0.4,2.4,'rgba(255,240,210,0.28)');
  ctx.strokeStyle='rgba(20,12,6,0.65)';ctx.lineWidth=1.1;
  for(const fo of [-2.2,0,2.2]){ctx.beginPath();ctx.moveTo(bax+fo,bay+3.6);ctx.lineTo(bax+fo*1.15,bay+5.2);ctx.stroke();}
  if(unit.cls==='knight'){ // detailed shield
    ctx.save();ctx.translate(-bw-3,sy+12);
    curve(ctx,[[-9,-14],[9,-14],[9,3],[0,16],[-9,3]],grad(ctx,-9,0,9,0,[[0,'#dbe5f0'],[1,'#7d8fa8']]),INK);
    curve(ctx,[[-6.4,-11.4],[6.4,-11.4],[6.4,2.4],[0,12.4],[-6.4,2.4]],c.color,INK);
    poly(ctx,[[0,-9],[4.2,-1.5],[0,7.5],[-4.2,-1.5]],c.accent,INK);
    cir(ctx,0,-1.5,2,'#fff2c8');
    for(const [x,y] of [[-7,-12],[7,-12],[-7,1],[7,1]])cir(ctx,x,y,1.2,'#d9b45b');
    ctx.restore();
  }
  // Layered pauldrons / shoulder cloth: silhouette reads armoured, not a blob.
  for(const sx of [-1,1]){
    ell(ctx,sx*(bw-2),sy+3,9.6,7.0,grad(ctx,sx*(bw-10),sy,sx*(bw+6),sy+8,[[0,shade(c.color,42)],[1,shade(c.color,-34)]]));
    ctx.strokeStyle=INK;ctx.lineWidth=1.9;ctx.beginPath();ctx.ellipse(sx*(bw-2),sy+3,9.6,7.0,0,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle=c.accent;ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(sx*(bw-2),sy+4.6,7.2,4.6,0,0.25,Math.PI-0.25);ctx.stroke();
    ell(ctx,sx*(bw-5),sy+0.5,3.4,2,'rgba(255,244,205,0.55)');
  }
  // neck + head with jaw shading
  ctx.fillStyle=shade(c.skin,-18);ctx.fillRect(-3.4,hy+8,6.8,7);
  curve(ctx,[[-10.2,hy-4],[-8,hy-11],[0,hy-13],[8,hy-11],[10.2,hy-4],[8,hy+7],[3.2,hy+12],[-3.2,hy+12],[-8,hy+7]],
    grad(ctx,-10,0,10,0,[[0,shade(c.skin,22)],[0.6,c.skin],[1,shade(c.skin,-26)]]),INK);
  ell(ctx,-4,hy-6,4.4,3.2,'rgba(255,255,255,0.30)');
  // ears for foes handled in headgear; hero ears
  if(c.team==='hero'){ell(ctx,-10,hy+1,2.2,3.2,c.skin);ell(ctx,10,hy+1,2.2,3.2,shade(c.skin,-16));}
  torsoDetail(ctx,unit.cls,c,bw,sy);
  ctx.save();ctx.translate(0,hy+7);ctx.rotate(pose.headTilt);ctx.translate(0,-hy-7);
  headgear(ctx,unit.cls,c,hy);
  hairFront(ctx,unit.cls,hy);
  face(ctx,unit.cls,c,hy);
  ctx.restore();
  // front arm + weapon
  const raise=(opts.attacking?-11:0)+pose.arm;
  const hx=bw+5+pose.armOut, hyy=sy+13+raise;
  limb(ctx,bw-3,sy+4,hx,hyy,9,shade(c.color,-12));
  limb(ctx,bw+1,sy+10+raise*0.6,hx,hyy,5.6,c.skin);
  weapon(ctx,c.weapon,hx,hyy,c.accent,time,pose.wrot+(opts.attacking?-0.5:0));
  // gripping glove drawn over the haft: cuff, knuckles, thumb
  cir(ctx,hx,hyy,4.3,shade(c.color,-30));
  ell(ctx,hx-1,hyy-1.2,2.7,2,'rgba(255,240,210,0.34)');
  ctx.strokeStyle='rgba(20,12,6,0.7)';ctx.lineWidth=1.15;ctx.lineCap='round';
  for(const fo of [-2.4,-0.8,0.8,2.4]){ctx.beginPath();ctx.arc(hx+fo*0.7,hyy+0.6,1.7,0.2,Math.PI-0.2);ctx.stroke();}
  ell(ctx,hx+3.4,hyy+1.6,1.7,2.4,shade(c.color,-18));
  // Warm sun rim on the lit side + cool bounce on the shadow side:
  // figures share the arena's golden-hour light instead of flat fills.
  ctx.strokeStyle='rgba(255,232,178,0.95)';ctx.lineWidth=3.2;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(bw-2,sy+2);ctx.quadraticCurveTo(bw+2,4,bw-3,15);ctx.stroke();
  ctx.beginPath();ctx.arc(1,hy,11,-0.9,0.7);ctx.stroke();
  ctx.strokeStyle='rgba(120,190,205,0.4)';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(-bw+2,sy+3);ctx.quadraticCurveTo(-bw-1,5,-bw+3,15);ctx.stroke();
  // Specular sheen sweep: polished armour / glossy cloth highlight.
  ctx.save();ctx.globalAlpha=0.11;
  const sheen=ctx.createLinearGradient(-bw,sy,bw,16);
  sheen.addColorStop(0,'rgba(255,255,255,0)');sheen.addColorStop(0.42,'rgba(255,246,220,0.85)');
  sheen.addColorStop(0.58,'rgba(255,255,255,0)');sheen.addColorStop(1,'rgba(20,30,50,0.35)');
  ctx.fillStyle=sheen;
  ctx.beginPath();ctx.ellipse(0,(sy+16)/2,bw-2,(16-sy)/2+4,0,0,Math.PI*2);ctx.fill();
  ctx.restore();
  if(unit.flash>0){
    ctx.globalAlpha=Math.min(0.75,unit.flash)*(unit.alpha===undefined?1:unit.alpha);
    ell(ctx,0,-8,bw+8,38,'#ffffff');
    ctx.globalAlpha=unit.alpha===undefined?1:unit.alpha;
  }
  ctx.restore();
}
