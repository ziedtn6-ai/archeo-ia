// Matières des thermes : marbres de couleur, granit, mosaïques, bronze, tuiles, eau et mer.
// La lumière indirecte vient de tex/lumiere.png (une valeur par sommet) ; les reflets d'une carte cubique par pièce, recalée sur ses murs.
import * as THREE from 'three';
import { NOISE } from './shaders.js';

export const SUN_SHADOW = /* glsl */`
uniform highp sampler2D uShadow,uShadowF; uniform mat4 uShadowM,uShadowMF; uniform float uShadowTexel;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 vogel(int i,float n,float a){ float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996+a; return r*vec2(cos(t),sin(t)); }
// pénombre qui s'élargit avec la distance à l'objet qui fait de l'ombre
float softShadow(vec3 wp, vec3 n, vec3 L){
  float nl=clamp(dot(n,L),0.,1.); vec3 c=(uShadowM*vec4(wp+n*(.018+.045*(1.-nl)),1.)).xyz*.5+.5;
  if(any(lessThan(c,vec3(.01)))||any(greaterThan(c,vec3(.99)))){ c=(uShadowMF*vec4(wp+n*.35,1.)).xyz*.5+.5; if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.; float s=0.; for(int i=0;i<5;i++) s+=step(c.z-.0009,texture2D(uShadowF,c.xy+vogel(i,5.,ign(gl_FragCoord.xy)*6.28)*uShadowTexel*1.6).r); return s*.2; }
  float a=ign(gl_FragCoord.xy)*6.2832, z=c.z-.00016, b=0., m=0.;
  for(int i=0;i<BLOCK_N;i++){ float d=texture2D(uShadow,c.xy+vogel(i,float(BLOCK_N),a)*uShadowTexel*7.).r; if(d<z){ b+=d; m+=1.; } }
  if(m<.5) return 1.;
  float pen=clamp((z-b/m)*SHADOW_RANGE*.016/SHADOW_WIDTH/uShadowTexel,1.,12.)*uShadowTexel, s=0.;
  for(int i=0;i<PCF_N;i++) s+=step(z,texture2D(uShadow,c.xy+vogel(i,float(PCF_N),a+1.)*pen).r);
  return s/float(PCF_N);
}`;

const MARBLES = /* glsl */`
// marbres antiques : k = 0 blanc, 1 jaune antique, 2 porphyre, 3 vert antique, 4 pavonazzetto, 5 cipolin, 6 noir, 7 rose
vec3 mc(int k, vec3 P, vec3 t){ float v=clamp((1.-t.g)*1.7,0.,1.); vec3 w=pow(t,vec3(2.2))*vec3(1.,.975,.93); if(k==0) return w; float n=vn3(P*1.3), z=vn3(P*6.3);
  if(k==1) return mix(mix(vec3(.60,.345,.105),vec3(.84,.625,.33),n*.6+z*.4),vec3(.30,.085,.035),pow(v,1.6)*.75);
  if(k==2){ float g=vn3(P*150.)*.7+vn3(P*330.)*.3, f=smoothstep(.010,.002,length(dFdx(P))); return mix(vec3(.135,.022,.034),vec3(.20,.036,.048),n)+vec3(.42,.25,.25)*smoothstep(.60,.70,g)*f+.02*(1.-f); }
  if(k==3){ float q=vn3(P*17.+z*2.), c=smoothstep(.56,.64,vn3(P*7.3+q*.8)*.65+q*.35), d=smoothstep(.60,.66,vn3(P*11.+40.+q)); return mix(mix(mix(vec3(.026,.074,.042),vec3(.070,.155,.090),z*.6+q*.4),vec3(.30,.38,.29),c*.55),vec3(.012,.030,.022),d*.6)+vec3(.35)*pow(v,2.2); }
  if(k==4) return mix(w*vec3(1.,.96,.94),vec3(.27,.115,.17),smoothstep(.22,.75,v+.35*smoothstep(.55,.75,z)));
  if(k==5){ float s=sin((P.y*1.0+P.x*.25)*9.+n*7.+z*1.6)*.5+.5; return mix(vec3(.62,.66,.54),vec3(.28,.38,.285),s*.70+v*.3); }
  if(k==6) return mix(vec3(.020,.021,.024),vec3(.50),pow(v,3.)*.8);
  return mix(mix(vec3(.50,.215,.165),vec3(.70,.43,.345),n*.5+z*.5),vec3(.80,.70,.62),pow(v,1.4)*.8); }
float caus(vec2 p,float t){ p+=(vec2(vn(p*1.7+t*.5),vn(p*1.7-t*.4+9.))-.5)*.8; float a=abs(vn(p*2.6+t*.35)*2.-1.), b=abs(vn(p*3.1-t*.4+17.)*2.-1.); return pow(1.-a,7.)*.6+pow(1.-b,9.)*.6+pow(1.-max(a,b),5.)*.8; }
`;
const MATTER = /* glsl */`
  vec3 gn=normalize(vWN), Vw=normalize(cameraPosition-vWP); float dist=length(cameraPosition-vWP), nearK=smoothstep(14.,3.,dist); int mt=int(vA.x+.5), pa=int(vA.y+.5);
  vec2 dx=dFdx(vM),dy=dFdy(vM); vec3 dp1=dFdx(vWP),dp2=dFdy(vWP),px=dp1,py=dp2;
  vec3 c2=cross(dp2,gn),c1=cross(gn,dp1), T=c2*dx.x+c1*dy.x, Bt=c2*dx.y+c1*dy.y; float iv=inversesqrt(max(max(dot(T,T),dot(Bt,Bt)),1e-20)); T*=iv; Bt*=iv;
  vec3 al=vec3(.5); vec2 sl=vec2(0.); sR=.6; sMet=0.; sF0=.04; sRefl=0.; sSheen=vec3(0.); sSSS=vec3(0.); sN=gn; sRF=.045; float cav=1.;
  vec3 tw=pow(abs(gn),vec3(5.)); tw/=tw.x+tw.y+tw.z;
  #define TRI(P,k) (textureGrad(uMarble,(P).zy*(k),px.zy*(k),py.zy*(k)).rgb*tw.x+textureGrad(uMarble,(P).xz*(k),px.xz*(k),py.xz*(k)).rgb*tw.y+textureGrad(uMarble,(P).xy*(k)+.37,px.xy*(k),py.xy*(k)).rgb*tw.z)
  if(mt==1){                                               // sols polis : marbre découpé, mosaïque, médaillon
    float l=floor(vA.y+.5); vec4 x=textureGrad(uAlb,vec3(vM,l),dx,dy), y=textureGrad(uAux,vec3(vM,l),dx,dy); al=x.rgb; float wear=vn(vWP.xz*.9)*.6+vn(vWP.xz*3.1)*.4; const float e=1./512.;
    float hx=textureGrad(uAux,vec3(vM+vec2(e,0.),l),dx,dy).r-y.r, hy=textureGrad(uAux,vec3(vM+vec2(0.,e),l),dx,dy).r-y.r; bool mosa=pa!=1; vec4 d1=textureGrad(uStone,vWP.xz*.55,px.xz*.55,py.xz*.55);
    al*=.93+.14*vn(vWP.xz*.37); sR=mosa?mix(.16,.34,wear)+.12*d1.b:clamp(mix(.05,.16,wear)+(y.g-.2)*.35,.045,.6); sRefl=mosa?mix(.85,.55,wear)*smoothstep(.75,.35,y.g):mix(1.,.75,wear)*smoothstep(.8,.35,y.g);
    float wet=smoothstep(.45,.75,vn(vWP.xz*.8+3.)*.7+vn(vWP.xz*2.9)*.3); al*=1.-.22*wet; sR=mix(sR,.05,wet*.7); sRefl=max(sRefl,wet*.95);   // flaques laissées par les baigneurs
    sl=(d1.rg-.5)*.012*(1.-wet)+(mosa?vec2(hx,hy)*.8*nearK*(1.-.8*wet):vec2(hx,hy)*.25*nearK); sN=normalize(gn-vec3(sl.x,0.,sl.y)); sSSS=vec3(.02);
  } else if(mt==2){                                        // marbre blanc sculpté : veines dans la masse
    vec3 p=vWP+vec3(vA.y*1.7,vA.y*.6,vA.y*2.3); al=mc(0,p,TRI(p,.62)); vec4 d1=textureGrad(uStone,p.xy*1.3+p.z,px.xy*1.3+px.z,py.xy*1.3+py.z); sl=(d1.rg-.5)*.05; float dirt=smoothstep(.55,.12,vOcc)*.55; al*=mix(vec3(1.),vec3(.76,.67,.54),dirt)*(.93+.10*vn3(vWP*.35)); sR=mix(.17,.36,vn3(vWP*6.)*.6+d1.b*.5)+dirt*.3; sSSS=vec3(.10,.075,.055); sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==3){                                        // granit : grains de feldspath, quartz et mica
    float f=smoothstep(.030,.004,length(px)+length(py)), g1=vn3(vWP*85.), g2=vn3(vWP*140.+31.), g3=vn3(vWP*48.+77.), big=vn3(vWP*.55+vA.z*9.); al=mix(vec3(.30,.275,.265),vec3(.40,.355,.335),big);
    vec3 gr=al; gr=mix(gr,vec3(.60,.50,.46),smoothstep(.56,.66,g3)); gr=mix(gr,vec3(.52,.52,.52),smoothstep(.62,.70,g2)*.7); gr=mix(gr,vec3(.045,.043,.045),smoothstep(.60,.68,g1)); al=mix(al*.94,gr,f); al*=.90+.18*vn3(vWP*vec3(2.,.35,2.));
    sR=.17+.20*g2*f+.10*big; sF0=.045; sN=normalize(gn+(vec3(g1,g2,g3)-.5)*.035*f);
  } else if(mt==0){                                        // enduit à la chaux, maisons, plafonds
    vec4 a=textureGrad(uStone,vWP.xy*.4+vWP.z*.4,(px.xy+px.z)*.4,(py.xy+py.z)*.4); float n=vn3(vWP*.7); al=mix(vec3(.74,.67,.55),vec3(.86,.80,.69),n*.6+a.b*.4); sR=.92; sF0=.025;
    if(pa==1){ float b=abs(fract(vWP.x*1.27)-.5); al=mix(vec3(.17,.085,.04),vec3(.27,.145,.07),n)*(b>.33?1.:.62); }
    else if(pa==2){ float h=vWP.y; al=h<1.5?vec3(.36,.055,.035)*(.8+.4*n):al; al*=smoothstep(.0,.03,abs(h-1.55)); }
    else if(pa==3){ float h=h21(floor(vWP.xz/19.+.5)); al*=mix(vec3(1.04,.98,.88),vec3(.92,.80,.66),h); vec2 q=vec2(vM.x*.55,vM.y*.42); vec2 f=abs(fract(q)-.5); if(abs(gn.y)<.5&&h21(floor(q)+h*40.)>.62) al=mix(al,vec3(.045,.035,.03),step(f.x,.13)*step(f.y,.20)); }
  } else if(mt==4){                                        // mosaïques de verre, stucs, frises, caissons dorés
    float l=floor(vA.y+.5); vec2 u=vM; vec4 x=textureGrad(uAlb,vec3(u,l),dx,dy), y=textureGrad(uAux,vec3(u,l),dx,dy); al=x.rgb; const float e=1./512.; float hx=textureGrad(uAux,vec3(u+vec2(e,0.),l),dx,dy).r-y.r, hy=textureGrad(uAux,vec3(u+vec2(0.,e),l),dx,dy).r-y.r;
    bool rel=pa==3||pa==6||pa==2; float k=pa==3||pa==6?2.1:pa==2?1.2:.45; sl=vec2(hx,hy)*k*smoothstep(60.,8.,dist)*3.; sR=y.g; sMet=smoothstep(.35,.75,y.b); if(sMet>0.) al=mix(al,vec3(1.,.72,.33)*(.50+.55*x.g),sMet);
    if(!rel){ vec2 c=floor(u*72.); float f=smoothstep(.5,.12,fwidth(u.x)*72.); sl+=(vec2(h21(c+1.),h21(c+9.))-.5)*.22*f; sR=clamp(y.g*.8+.10*(1.-f),.12,.8); sF0=.055; } else { cav=mix(.42,1.,smoothstep(.05,.62,y.r)); sR=max(sR,.22); al*=.94+.12*vn3(vWP*.6); }
    sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==5){                                        // bronze patiné, poli là où la main passe
    float n=vn3(vWP*7.), z=vn3(vWP*33.), pat=smoothstep(.42,.75,n*.6+z*.4)*smoothstep(1.1,.2,vOcc); al=mix(vec3(.62,.36,.15),vec3(.80,.54,.26),z); sMet=1.-.85*pat; al=mix(al,vec3(.10,.24,.19),pat*.8); sR=mix(.24,.62,pat)+.10*z; sN=normalize(gn+(vec3(z,n,vn3(vWP*33.+9.))-.5)*.06);
  } else if(mt==6){                                        // murs plaqués de marbres de couleur, en registres
    float h=vM.y,a0=0.,a1=1.,w=1.; int tr=-2; vec3 TT=pa==0?vec3(6.4,11.3,15.2):pa==1?vec3(5.9,9.4,13.):pa==2?vec3(5.15,9.,13.):vec3(8.25,10.1,15.45); float bd=0.;
    if(h<.34) tr=-1; else if(h<.52) tr=-2; else if(h<1.9){ a0=.52;a1=1.9;w=1.567;tr=0; } else if(h<2.08) tr=-2; else if(h<TT.x){ a0=2.08;a1=TT.x;w=2.35;tr=1; } else if(h<TT.x+.5){ tr=-3; bd=TT.x; } else if(h<TT.y){ a0=TT.x+.5;a1=TT.y;w=1.958;tr=2; } else if(h<TT.y+.5){ tr=-3; bd=TT.y; } else if(h<TT.z){ a0=TT.y+.5;a1=TT.z;w=1.567;tr=3; }
    float aw=fwidth(vM.x)+fwidth(vM.y); vec4 d1=textureGrad(uStone,vM*.5,dx*.5,dy*.5); sR=.11+.13*vn(vM*.8)+.06*d1.b; sl=(d1.rg-.5)*.012;
    if(tr==-3){ vec2 u=vec2(vM.x/1.0,mix(.745,.255,(h-bd)/.5)); vec2 g=vec2(1.,-.98); vec4 x=textureGrad(uAlb,vec3(u,2.),dx*g,dy*g), y=textureGrad(uAux,vec3(u,2.),dx*g,dy*g); al=x.rgb; sMet=smoothstep(.35,.75,y.b); al=mix(al,vec3(1.,.72,.33)*(.5+.55*x.g),sMet); sR=max(.2,y.g); const float e=1./512.; sl=vec2(textureGrad(uAux,vec3(u+vec2(e,0.),2.),dx*g,dy*g).r-y.r,-textureGrad(uAux,vec3(u+vec2(0.,e),2.),dx*g,dy*g).r+y.r)*3.*nearK; }
    else if(tr<0){ vec3 t=textureGrad(uMarble,vM*.6,dx*.6,dy*.6).rgb; al=mc(tr==-1?6:0,vec3(vM,3.),t); if(tr==-2&&h<2.1){ float q=h<1.?(h-.34)/.18:(h-1.9)/.18; sl.y+=cos(q*9.4)*.55*clamp(.03/aw,0.,1.); } if(tr==-2) al*=.9; }
    else { float c=floor(vM.x/w+.5), x=vM.x-c*w, y=h-(a0+a1)*.5, ex=w*.5-abs(x), ey=(a1-a0)*.5-abs(y), d=min(ex,ey); vec2 sd=ex<ey?vec2(sign(x),0.):vec2(0.,sign(y)); float m2=mod(c,2.), m4=mod(c,4.); int k;
      if(tr==0) k=m2<.5?1:2; else if(tr==1) k=m2<.5?4:(m4<2.?3:1); else if(tr==2) k=m2<.5?7:5; else k=m2<.5?1:4; if(pa==1&&tr==1) k=m2<.5?5:(m4<2.?1:7); if(pa==3&&tr==1) k=m2<.5?1:(m4<2.?2:3); if(pa==2&&tr==1) k=m2<.5?3:7;
      bool disc=(tr==0&&m2<.5)||(tr==2&&m2>.5); float R=min(w,a1-a0)*.27, rr=length(vec2(x,y));
      vec2 off=vec2(h21(vec2(c,float(tr))+3.),h21(vec2(c,float(tr))+17.))*7.; vec3 t=textureGrad(uMarble,(vec2(abs(x),y)+off)*.52,dx*.52,dy*.52).rgb; vec3 P=vec3(vec2(abs(x),y)+off,float(tr)*3.);
      if(d<.095){ al=mc(0,P,t); al*=mix(1.,.45,smoothstep(.004+aw*.5,.0,d)*clamp(.012/aw,0.,1.)); }
      else if(d<.175){ float q=(d-.095)/.08; al=mc(tr==1?2:6,P,t); if(tr==1) al=mix(al,vec3(.8,.55,.24),.0); sl-=sd*sin(q*6.283)*.75*clamp(.03/aw,0.,1.); }
      else if(disc&&rr<R+.05){ al=rr<R?mc(tr==0?3:2,P+9.,t):mc(0,P,t); if(rr>R) sl+=normalize(vec2(x,y))*sin((rr-R)/.05*6.28)*.5*clamp(.02/aw,0.,1.); }
      else al=mc(k,P,t); al*=1.-.35*smoothstep(.03,.0,abs(d-.18))*clamp(.03/aw,0.,1.); }
    al*=mix(1.,.80,smoothstep(.5,.0,h)*vn(vM*3.)); sSSS=vec3(.02); sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==7){ float n=vn3(vWP*24.), z=vn3(vWP*95.); al=mix(vec3(1.,.70,.31),vec3(1.,.80,.46),n)*mix(.42,1.,smoothstep(.0,.42,vOcc)); sMet=1.; sR=.17+.20*n+.05*z; sN=normalize(gn+(vec3(z,vn3(vWP*95.+20.),n)-.5)*.10); }
  else if(mt==8){ al=vec3(.95,.945,.93); sMet=1.; sR=.03+.03*vn3(vWP*40.); }
  else if(mt==9){                                          // terre cuite patinée
    vec3 p=vWP*vec3(1.,1.,1.); vec4 a=textureGrad(uStone,vM*1.7,dx*1.7,dy*1.7), b=textureGrad(uStone,vM*.45+vA.z,dx*.45,dy*.45); float n=vn3(p*5.+vA.z)*.6+vn3(p*17.)*.4, h=vWP.y, turn=vn(vec2(h*160.,vA.z))*nearK;
    al=mix(vec3(.36,.125,.052),vec3(.60,.265,.130),a.b*.5+n*.5); al=mix(al,vec3(.70,.40,.24),smoothstep(.5,.9,b.b)*.35);
    float salt=smoothstep(.50,.78,b.b*.55+n*.55)*smoothstep(.75,.12,h); al=mix(al,vec3(.76,.70,.61),salt*.62);                         // sels blancs laissés par l'arrosage
    float damp=smoothstep(.20,.02,h+(n-.5)*.16); al*=mix(1.,.46,damp); al=mix(al,vec3(.075,.095,.030),smoothstep(.55,.8,vn3(p*8.+3.)+damp*.25)*damp*.7);   // humidité et mousse au pied
    al*=mix(.42,1.,smoothstep(.02,.55,vOcc)); sl=(a.rg-.5)*.55+(b.rg-.5)*.25+vec2(0.,turn-.5)*.10; sR=mix(.88,.62,damp); sF0=.035; sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==10){ vec4 a=textureGrad(uStone,vM*vec2(3.,1.3),dx*vec2(3.,1.3),dy*vec2(3.,1.3)); al=mix(vec3(.075,.058,.040),vec3(.26,.215,.16),smoothstep(.2,.75,a.b)); al=mix(al,vec3(.16,.19,.09),smoothstep(.55,.8,vn3(vWP*6.))*.4); sl=(a.rg-.5)*vec2(1.6,.6); sR=.92; sN=normalize(gn-(T*sl.x+Bt*sl.y)); }
  else if(mt==11){ vec4 a=textureGrad(uStone,vM*2.6,dx*2.6,dy*2.6), b=textureGrad(uStone,vM*7.,dx*7.,dy*7.); al=mix(vec3(.022,.013,.008),vec3(.115,.070,.040),a.b*.6+b.b*.5); sl=(a.rg-.5)*1.6+(b.rg-.5)*1.3; sR=.96; sN=normalize(gn-(T*sl.x+Bt*sl.y)); cav=mix(.5,1.,b.b); }
  else if(mt==12){ float n=vn3(vWP*60.); al=mix(vec3(.36,.30,.23),vec3(.62,.57,.49),vn3(floor(vWP*25.)))*(.8+.3*n); sR=.75; }

  else if(mt==13){                                         // eau : fond de mosaïque vu par réfraction, caustiques, reflets
    vec2 p=vWP.xz; float t=uTime, D=pa==0?1.35:pa==3?.16:.95, sc=pa==3?.35:1.; vec2 g=(vec2(vn(p*1.6/sc+t*.55),vn(p*1.6/sc-t*.5+7.))-.5)*.075+(vec2(vn(p*4.3/sc+t*1.1),vn(p*4.3/sc-t+17.))-.5)*.065+(vec2(vn(p*11./sc-t*1.9),vn(p*11./sc+t*1.7+27.))-.5)*.035; g*=smoothstep(60.,4.,dist)*.75+.25; g+=ondes(vWP,t)*.7;
    sN=normalize(vec3(-g.x,1.,-g.y)); vec3 rf=refract(-Vw,sN,.75); float ry=max(-rf.y,.25); vec2 q=p+rf.xz/ry*D; float path=D/ry; const float tl=1./3.2; vec3 bt=textureGrad(uAlb,vec3(q*tl,4.),px.xz*tl,py.xz*tl).rgb; if(pa==3) bt=mc(1,vec3(q,1.),vec3(.8));
    float ca=caus(q*(pa==3?3.:1.),t); vec3 ab=exp(-path*vec3(.62,.13,.11)); al=bt*ab+vec3(.012,.115,.120)*(1.-ab.r); al*=.72+1.5*ca; float ed=min(vM.x,vM.y); if(pa!=3) al=mix(vec3(.42,.44,.41),al,smoothstep(.0,.05,ed+g.x*.3)*.7+.3); sR=.02; sF0=.02; sRF=.022; sRefl=pa<2?1.:0.; }
  else if(mt==14){ vec3 p=vWP+vA.z; vec3 t=TRI(p,.55); al=mc(pa,p,t); sR=.13+.12*vn3(vWP*4.); sSSS=vec3(.02); sN=normalize(gn+(vec3(vn3(vWP*9.),vn3(vWP*9.+9.),vn3(vWP*9.+19.))-.5)*.012); al*=mix(1.,.8,smoothstep(.5,.1,vOcc)); }
  else if(mt==15){                                         // tuiles : tegulae et imbrices
    vec2 f=fract(vM), id=floor(vM+vec2(.5,0.)); float aw=clamp(1.-fwidth(vM.x)*1.4,0.,1.), t=(f.x<.5?f.x:f.x-1.)/.24, im=step(abs(t),1.), h=h21(id+3.), n=vn3(vWP*2.1); al=mix(vec3(.38,.135,.060),vec3(.60,.27,.135),h*.6+n*.4); al=mix(al,vec3(.52,.40,.27),smoothstep(.62,.9,vn3(vWP*.8+5.))*.45); al=mix(al,vec3(.17,.11,.07),smoothstep(.66,.8,n)*.35);
    al*=mix(.86,mix(.62,1.12,im),aw)*mix(1.,mix(.55,1.,smoothstep(.0,.14,f.y)),aw); sl=vec2(im*t*.95*aw,-(.16-.25*step(f.y,.08))*aw); sR=.86; sN=normalize(gn-(T*sl.x+Bt*sl.y)); }
  else if(mt==16){                                         // murs extérieurs : blocs, enduit clair ; coupoles couvertes de plaques
    if(pa==2){ vec2 q=vM; q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q); float aw=clamp(1.-fwidth(q.y)*1.6,0.,1.), h=h21(floor(q)+7.); al=mix(vec3(.52,.44,.34),vec3(.68,.60,.48),h*.5+.5*vn3(vWP*.6)); al*=mix(1.,mix(.6,1.,smoothstep(.0,.16,f.y)*smoothstep(.0,.06,min(f.x,1.-f.x))),aw); sR=.8; }
    else { vec2 q=vec2(vM.x/1.35,vM.y/.56); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q), e=min(f,1.-f)*vec2(1.35,.56); float m=min(e.x,e.y), aw=clamp(1.-fwidth(q.y)*1.6,0.,1.), h=h21(floor(q)+7.); vec4 a=textureGrad(uStone,vM*.35,dx*.35,dy*.35); float n=vn3(vWP*.33);
      al=mix(vec3(.60,.49,.345),vec3(.76,.665,.505),h*.45*aw+n*.4+a.b*.25); al*=mix(1.,smoothstep(.0,.018,m)*.4+.6,aw); al=mix(al,vec3(.36,.29,.20),smoothstep(.60,.85,vn(vec2(vM.x*1.7,vM.y*.14))*.75+a.b*.3)*.35); if(vWP.y<-4.8) al*=mix(vec3(.30,.34,.24),vec3(1.),smoothstep(-6.2,-4.9,vWP.y+n*.5)); if(pa==1) al*=.12; sl=(a.rg-.5)*.5; sR=.9; sN=normalize(gn-(T*sl.x+Bt*sl.y)); } }
  else if(mt==17){ vec2 p=vWP.xz; float n=vn(p*.12)*.6+vn(p*.9)*.4; vec4 a=textureGrad(uStone,p*.4,px.xz*.4,py.xz*.4); al=mix(vec3(.58,.47,.31),vec3(.76,.66,.48),n*.6+a.b*.4); if(pa==1) al=mix(vec3(.66,.52,.33),vec3(.80,.68,.48),n); sl=(a.rg-.5)*.6; sR=.95; sN=normalize(gn-vec3(sl.x,0.,sl.y)); }
  else if(mt==18){ float n=vn3(vWP*3.), z=vn3(vWP*11.); al=mix(vec3(.012,.030,.012),vec3(.050,.085,.026),n*.5+z*.5); sR=.9; sN=normalize(gn+(vec3(z,n,vn3(vWP*11.+9.))-.5)*.9); }
  else {                                                   // rivage, champs, montagne au loin
    vec2 p=vWP.xz; float n=vn(p*.02)*.5+vn(p*.09)*.3+vn(p*.5)*.2, st=clamp(1.-gn.y,0.,1.); vec3 gr=mix(vec3(.115,.140,.050),vec3(.42,.355,.19),smoothstep(.3,.7,n)); if(pa==1) gr=mix(vec3(.075,.105,.060),vec3(.24,.215,.155),smoothstep(.35,.75,n*.6+st)); else { gr=mix(gr,vec3(.70,.60,.42),smoothstep(-3.5,-5.6,vWP.y)); gr=mix(gr,vec3(.05,.08,.03),smoothstep(.60,.68,vn(p*.16+7.))*.8*step(-3.,vWP.y)); } al=gr; sR=.95; sN=normalize(gn+vec3(vn(p*.3)-.5,0.,vn(p*.3+9.)-.5)*.5); }
  sOcc=cav; diffuseColor.rgb=al;
`;
export function palaceMaterial(S, Z) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, S, Z);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aUv; attribute vec3 aMat; attribute vec3 aE; varying vec3 vWP,vWN,vE; varying vec2 vM; varying vec3 vA; varying float vOcc; uniform float uMean,uFill;`)
      .replace('#include <project_vertex>', `vWP=transformed; vWN=objectNormal; vM=aUv; vA=aMat; vE=aE*aE*16.; vE*=uFill; vOcc=clamp(dot(vE,vec3(.33))/uMean,0.,1.); vec4 mvPosition=viewMatrix*vec4(transformed,1.); gl_Position=projectionMatrix*mvPosition;`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP,vWN,vE; varying vec2 vM; varying vec3 vA; varying float vOcc; uniform vec3 uSunDir,uSunCol,uBoxA,uBoxB,uBoxP; uniform float uTime,uReflOn; uniform mat4 uReflM;
      uniform sampler2D uStone,uMarble,uRefl; uniform highp sampler2DArray uAlb,uAux; ${NOISE} ${SUN_SHADOW}
      uniform vec4 uRip[8]; // ondes faites par la main (gestes.js)
      vec2 ondes(vec3 P,float t){ vec2 g=vec2(0.); for(int i=0;i<8;i++){ float a=t-uRip[i].w; if(a<0.||a>3.2||abs(P.y-uRip[i].y)>.3) continue; vec2 d=P.xz-uRip[i].xz; float l=length(d)+1e-4, f=l-a*.62; g+=d/l*cos(f*52.)*exp(-f*f*(26./(1.+a*2.)))*exp(-a*1.25)/(1.+l*1.6)*.95; } return g; }
      vec3 sN,sSheen,sSSS; float sR,sMet,sF0,sRefl,sOcc,sRF; ${MARBLES}`)
      .replace('#include <map_fragment>', MATTER)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sR,.015,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sMet;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);')
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
        { vec3 a=(uBoxB-vWP)/reflectVec, b=(uBoxA-vWP)/reflectVec, mx=max(a,b); float t=min(min(mx.x,mx.y),mx.z); if(t>0.&&t<200.) reflectVec=normalize(vWP+reflectVec*t-uBoxP); }`))
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment + '\nmaterial.specularColor=mix(vec3(sF0),diffuseColor.rgb,metalnessFactor);');
    f = f.replace('#include <lights_fragment_begin>', 'float sunVis=dot(gn,uSunDir)>0.?softShadow(vWP,gn,uSunDir):0.;\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunVis;'));
    f = f.replace('#include <aomap_fragment>', `
      float oc=clamp(vOcc*1.5,.06,1.)*sOcc; vec3 E=vE*sOcc;
      reflectedLight.indirectDiffuse=diffuseColor.rgb*(1.-metalnessFactor)*E*RECIPROCAL_PI;
      reflectedLight.indirectDiffuse+=sSheen*(E+uSunCol*sunVis*.5)*RECIPROCAL_PI+sSSS*uSunCol*sunVis*diffuseColor.rgb*.25;
      reflectedLight.indirectSpecular*=mix(oc,min(1.,oc*1.6),metalnessFactor);
      { vec3 d=vec3(-uSunDir.x,uSunDir.y,-uSunDir.z); float fc=dot(gn,-d); if(vWP.y>.05&&fc>.0&&vWP.z<-9.&&vWP.z>-31.&&abs(vWP.x)<28.){ vec3 q=vWP-d*(vWP.y+.12)/d.y; if(abs(q.x)<24.5&&q.z>-26.8&&q.z<-20.8){ vec3 c=(uShadowM*vec4(q+vec3(0.,.1,0.),1.)).xyz*.5+.5; float lit=0.; for(int i=0;i<4;i++) lit+=step(c.z-.0003,textureLod(uShadow,c.xy+vogel(i,4.,1.)*.006,0.).r)*.25; reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*lit*fc*caus(q.xz*.8,uTime)*exp(-vWP.y*.03)*.30*RECIPROCAL_PI*2.; } } }
      if(sRefl>0.&&uReflOn>.5){ // reflet exact de la salle dans le sol poli et dans l'eau
        vec4 rp=uReflM*vec4(vWP,1.); vec2 ru=rp.xy/rp.w*.5+.5; ru+=(viewMatrix*vec4(sN-gn,0.)).xy*(mt==13?vec2(.9,1.5):vec2(1.1,2.2)); vec3 rc=textureLod(uRefl,ru,1.+sR*9.).rgb*.65+textureLod(uRefl,ru,3.4).rgb*.35;
        float nv=clamp(dot(sN,Vw),0.,1.), F=sRF+(1.-sRF)*pow(1.-nv,5.); reflectedLight.indirectSpecular=rc*F*sRefl*1.1; reflectedLight.indirectDiffuse*=1.-F; }`);
    sh.fragmentShader = f;
  };
  m.defines = { ...m.defines, ...S.__defs }; m.customProgramCacheKey = () => 'thermes' + JSON.stringify(S.__defs); return m;
}

// ---------- feuilles et fruits d'oranger ----------
export function leafMaterial(S, fruit = false) {
  const m = new THREE.MeshStandardMaterial({ side: fruit ? THREE.FrontSide : THREE.DoubleSide, roughness: fruit ? .42 : .30 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, S);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWP,vWN,vS; varying vec4 vL; varying vec2 vT; uniform float uTime; ${fruit ? '' : 'attribute vec4 aLeaf; attribute vec3 aOut;'}`)
      .replace('#include <project_vertex>', `vec4 wp4=instanceMatrix*vec4(transformed,1.); ${fruit ? 'vL=vec4(.5,1.,0.,0.); vS=normalize(mat3(instanceMatrix)*objectNormal);' : `vL=aLeaf; vS=aOut; float g=.5+.5*sin(uTime*.4+wp4.x*.2); wp4.xyz+=vec3(sin(uTime*1.9+wp4.x*4.+aLeaf.x*6.),sin(uTime*2.3+aLeaf.x*9.)*.6,cos(uTime*1.6+wp4.z*4.))*.007*g*(1.+transformed.y);`}
      vT=position.xy; vWP=wp4.xyz; vWN=normalize(mat3(instanceMatrix)*objectNormal); vec4 mvPosition=viewMatrix*wp4; gl_Position=projectionMatrix*mvPosition;`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP,vWN,vS; varying vec4 vL; varying vec2 vT; uniform vec3 uSunDir,uSunCol; uniform float uTime; ${NOISE} ${SUN_SHADOW} float sAO; vec3 sN;`)
      .replace('#include <map_fragment>', fruit ? `float n=vn3(vWP*320.); sN=normalize(normalize(vWN)+(vec3(n,vn3(vWP*320.+9.),vn3(vWP*320.+19.))-.5)*.22); diffuseColor.rgb=mix(vec3(.78,.22,.012),vec3(.88,.36,.02),vn3(vWP*13.)); sAO=.55;`
        : `sN=normalize(vWN); if(dot(sN,cameraPosition-vWP)<0.) sN=-sN; float mid=smoothstep(.030,.006,abs(vT.x)), ve=smoothstep(.10,.0,abs(fract((vT.y-abs(vT.x)*.9)*9.)-.5))*.5; sN=normalize(sN+(viewMatrix*vec4(0.)).xyz+cross(sN,vec3(0,1,0))*(vT.x*.6));
          vec3 top=mix(vec3(.018,.062,.012),vec3(.055,.125,.022),vL.x); if(vL.x>.93) top=vec3(.20,.21,.03); diffuseColor.rgb=mix(top,top*1.9+vec3(.01,.02,.0),max(mid,ve*.5)); if(!gl_FrontFacing) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.19,.07),.6); sAO=vL.y;`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);');
    f = f.replace('#include <lights_fragment_begin>', 'float sunVis=softShadow(vWP,normalize(vS),uSunDir);\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunVis;'));
    f = f.replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=sAO*(.55+.45*vS.y); reflectedLight.indirectSpecular*=sAO*.55;
      ${fruit ? 'reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*sunVis*.06;' : `// translucidité : le soleil traverse la feuille et l'allume en vert tendre
      vec3 Vw=normalize(cameraPosition-vWP); float thru=max(0.,-dot(sN,uSunDir)), hal=pow(max(0.,dot(-Vw,uSunDir)),4.); reflectedLight.directDiffuse+=vec3(.36,.56,.05)*(1.-.45*max(mid,ve))*uSunCol*sunVis*(thru*.20+hal*.16);`}`);
    sh.fragmentShader = f;
  };
  m.defines = { ...m.defines, ...S.__defs }; m.customProgramCacheKey = () => (fruit ? 'fruit' : 'feuille') + JSON.stringify(S.__defs); return m;
}
// ---------- mer ----------
export function seaMaterial(S, sky) {
  return new THREE.ShaderMaterial({ uniforms: { ...S, uSky: { value: sky } }, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `precision highp float; varying vec3 vP; uniform sampler2D uSky; uniform vec3 uSunDir,uSunCol; uniform float uTime; ${NOISE}
      vec3 env(vec3 n){ n.y=abs(n.y)+.004; n=normalize(n); return min(textureLod(uSky,vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5),0.).rgb,vec3(6.)); }
      vec2 slope(vec2 p,float d){ float t=uTime; vec2 g=vec2(0.); g+=vec2(.35,.94)*cos(dot(p,vec2(.35,.94))*.42+t*1.1+vn(p*.05)*5.)*.055; g+=vec2(-.3,.95)*cos(dot(p,vec2(-.3,.95))*.83+t*1.6+vn(p*.09+3.)*5.)*.05;
        float f1=smoothstep(140.,10.,d), f2=smoothstep(45.,3.,d); g+=(vec2(vn(p*1.1+t*.8),vn(p*1.1-t*.7+9.))-.5)*.30*(.35+.65*f1); g+=(vec2(vn(p*3.7+t*1.6),vn(p*3.7-t*1.5+19.))-.5)*.26*f2; return g; }
      void main(){ vec3 V=vP-cameraPosition; float d=length(V); V/=d; vec2 g=slope(vP.xz,d); vec3 N=normalize(vec3(-g.x,1.,-g.y)); float nv=max(dot(N,-V),.02), F=.02+.98*pow(1.-nv,5.); F*=mix(1.,.62,smoothstep(60.,400.,d));
        float sh=clamp((-36.-vP.z)/70.,0.,1.); vec3 body=mix(vec3(.030,.230,.225),vec3(.006,.062,.110),smoothstep(.0,.75,sh+(vn(vP.xz*.03)-.5)*.5)); vec3 c=mix(body,env(reflect(V,N)),F);
        vec3 H=normalize(uSunDir-V); float k=mix(420.,90.,smoothstep(20.,300.,d)); c+=uSunCol*pow(max(dot(N,H),0.),k)*mix(2.2,.55,smoothstep(20.,300.,d));
        float e=-37.6-vP.z+sin(vP.x*.21+uTime*.5)*.5+vn(vP.xz*.5+uTime*.2)*1.4, fo=smoothstep(2.2,.2,e)*smoothstep(.35,.7,vn(vP.xz*2.4+uTime*.5)*.6+vn(vP.xz*6.-uTime*.4)*.4+.12*sin(uTime*.9+vP.x*.1)); float cr=smoothstep(.80,.93,vn(vP.xz*vec2(.16,.5)+vec2(0.,uTime*.25)))*smoothstep(.45,.8,vn(vP.xz*2.1+uTime*.4))*smoothstep(260.,30.,d)*.5; c=mix(c,vec3(1.5,1.45,1.35),clamp(fo*.8+cr,0.,.85));
        gl_FragColor=vec4(c,1.); }` });
}
