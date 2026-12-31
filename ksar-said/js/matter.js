// Matières du palais : marbre de Carrare, faïence, dorures, velours, terre cuite, eau.
// La lumière indirecte vient de tex/lumiere.png (une valeur par sommet) ; les reflets d'une carte cubique par pièce, recalée sur ses murs.
import * as THREE from 'three';
import { NOISE } from './shaders.js';

export const SUN_SHADOW = /* glsl */`
uniform highp sampler2D uShadow; uniform mat4 uShadowM; uniform float uShadowTexel;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 vogel(int i,float n,float a){ float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996+a; return r*vec2(cos(t),sin(t)); }
// pénombre qui s'élargit avec la distance à l'objet qui fait de l'ombre
float softShadow(vec3 wp, vec3 n, vec3 L){
  float nl=clamp(dot(n,L),0.,1.); vec3 c=(uShadowM*vec4(wp+n*(.018+.045*(1.-nl)),1.)).xyz*.5+.5;
  if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.;
  float a=ign(gl_FragCoord.xy)*6.2832, z=c.z-.00016, b=0., m=0.;
  for(int i=0;i<BLOCK_N;i++){ float d=texture2D(uShadow,c.xy+vogel(i,float(BLOCK_N),a)*uShadowTexel*7.).r; if(d<z){ b+=d; m+=1.; } }
  if(m<.5) return 1.;
  float pen=clamp((z-b/m)*SHADOW_RANGE*.016/SHADOW_WIDTH/uShadowTexel,1.,12.)*uShadowTexel, s=0.;
  for(int i=0;i<PCF_N;i++) s+=step(z,texture2D(uShadow,c.xy+vogel(i,float(PCF_N),a+1.)*pen).r);
  return s/float(PCF_N);
}`;

const MATTER = /* glsl */`
  vec3 gn=normalize(vWN), Vw=normalize(cameraPosition-vWP); float dist=length(cameraPosition-vWP), nearK=smoothstep(14.,3.,dist); int mt=int(vA.x+.5), pa=int(vA.y+.5);
  vec2 dx=dFdx(vM),dy=dFdy(vM); vec3 dp1=dFdx(vWP),dp2=dFdy(vWP),px=dp1,py=dp2;
  vec3 c2=cross(dp2,gn),c1=cross(gn,dp1), T=c2*dx.x+c1*dy.x, Bt=c2*dx.y+c1*dy.y; float iv=inversesqrt(max(max(dot(T,T),dot(Bt,Bt)),1e-20)); T*=iv; Bt*=iv;
  vec3 al=vec3(.5); vec2 sl=vec2(0.); sR=.6; sMet=0.; sF0=.04; sRefl=0.; sSheen=vec3(0.); sSSS=vec3(0.); sN=gn; float cav=1.;
  if(mt==1){                                               // dallage de marbre poli
    vec2 p=vM; float sz=pa==1?.62:.80; vec2 q=p/sz; float cab=0.; vec2 id=floor(q), f=fract(q); vec2 e=(.5-abs(f-.5))*sz; float m=min(e.x,e.y);
    float dk=0.; if(pa==0){ vec2 k=abs(fract(q+.5)-.5)*sz; float d=k.x+k.y, w=.150; vec2 fw=vec2(fwidth(p.x)+fwidth(p.y))*.7; dk=smoothstep(w+fw.x,w-fw.x,d); if(d<w){ id=floor(q+.5)+91.; m=(w-d)*.707; } else m=min(m+step(e.x+e.y,0.)*0.,(d-w)*.707); m=min(m,d<w?m:min(e.x,e.y)); }
    else dk=mod(id.x+id.y,2.);
    float h=h21(id+3.1), h2=h21(id+17.7), h3=h21(id+41.3); vec2 r=h<.25?vec2(1,0):h<.5?vec2(0,1):h<.75?vec2(-1,0):vec2(0,-1); mat2 R=mat2(r.x,r.y,-r.y,r.x); 
    vec3 mb=textureGrad(uMarble,R*p/2.1+vec2(h2,h3),R*dx/2.1,R*dy/2.1).rgb; vec3 mk=textureGrad(uMarble,R*p/1.1+vec2(h3,h),R*dx/1.1,R*dy/1.1).rgb;
    vec3 lt=pow(mb,vec3(2.2))*mix(vec3(.90,.89,.87),vec3(1.02,1.,.96),h2); vec3 bl=mix(vec3(.030,.032,.036),vec3(.42),pow(clamp(1.-mk.g,0.,1.)*1.5,3.))+.010*h2; al=mix(lt,bl,dk);
    float aa=fwidth(p.x)+fwidth(p.y), j=smoothstep(.0030+aa*.6,.0012,m)*clamp(.012/(aa+.004),0.,1.); al=mix(al,vec3(.30,.28,.25),j*.75);
    vec4 d1=textureGrad(uStone,p*.55,dx*.55,dy*.55); float wear=vn(p*.9)*.6+vn(p*3.1)*.4; sR=mix(.06,.17,wear)+.05*d1.b+j*.5; sRefl=(1.-j)*mix(1.,.72,wear);
    sl=(vec2(h2,h3)-.5)*.010*nearK+(d1.rg-.5)*.010; sN=normalize(gn-vec3(sl.x,0.,sl.y)); sSSS=vec3(.03);
  } else if(mt==2){                                        // marbre sculpté : veines dans la masse
    vec3 p=vWP+vec3(vA.y*1.7,vA.y*.6,vA.y*2.3), w=pow(abs(gn),vec3(5.)); w/=w.x+w.y+w.z; const float k=.62; 
    vec3 m=textureGrad(uMarble,p.zy*k,px.zy*k,py.zy*k).rgb*w.x+textureGrad(uMarble,p.xz*k,px.xz*k,py.xz*k).rgb*w.y+textureGrad(uMarble,p.xy*k+.37,px.xy*k,py.xy*k).rgb*w.z;
    al=pow(m,vec3(2.2))*vec3(1.,.975,.93); vec4 d1=textureGrad(uStone,p.xy*1.3+p.z,px.xy*1.3+px.z,py.xy*1.3+py.z); sl=(d1.rg-.5)*.05; float dirt=smoothstep(.55,.15,vOcc)*.6; al*=mix(vec3(1.),vec3(.74,.66,.54),dirt); sR=mix(.16,.34,vn3(vWP*6.)*.6+d1.b*.5)+dirt*.3; sSSS=vec3(.10,.075,.055); sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==0){                                        // enduit à la chaux
    vec4 a=textureGrad(uStone,vM*.55,dx*.55,dy*.55), b=textureGrad(uStone,vM*.13+.3,dx*.13,dy*.13); al=mix(vec3(.80,.765,.69),vec3(.90,.875,.81),b.b*.7+a.b*.3)*(.95+.08*vn(vM*.7)); sl=(a.rg-.5)*.10+(b.rg-.5)*.03; sR=.92; sF0=.025; sN=normalize(gn-(T*sl.x+Bt*sl.y)); if(pa==1) al*=vec3(.86,.83,.78);
  } else if(mt==3){                                        // claveaux noirs et blancs
    float e=vM.y; vec4 a=textureGrad(uStone,vWP.xy*.9+vWP.z,px.xy*.9+px.z,py.xy*.9+py.z); vec3 m=textureGrad(uMarble,(vWP.xy+vWP.zz)*.8+vA.z*7.,(px.xy+px.zz)*.8,(py.xy+py.zz)*.8).rgb;
    al=pa==1?mix(vec3(.022,.021,.023),vec3(.15),pow(1.-m.g,2.)):pow(m,vec3(2.2))*mix(vec3(.90,.85,.76),vec3(.98,.95,.88),vA.z); sl=(a.rg-.5)*.10; sR=mix(.28,.46,a.b); sN=normalize(gn-(T*sl.x+Bt*sl.y)); sSSS=pa==1?vec3(0.):vec3(.05);
  } else if(mt==4){                                        // motifs : faïence, peintures, tapis, stuc
    float l=vA.y+.5; l=floor(l); vec2 u=vM; 
    if(pa==4||pa==5){ vec3 vt=Vw; } 
    vec4 x=textureGrad(uAlb,vec3(u,l),dx,dy), y=textureGrad(uAux,vec3(u,l),dx,dy); al=x.rgb; const float e=1./512.; float hx=textureGrad(uAux,vec3(u+vec2(e,0.),l),dx,dy).r-y.r, hy=textureGrad(uAux,vec3(u+vec2(0.,e),l),dx,dy).r-y.r;
    float k=pa==6?1.5:pa==3||pa==2?.85:pa==4||pa==5?.5:.42; sl=vec2(hx,hy)*k*smoothstep(26.,4.,dist)*3.; sR=y.g; sMet=smoothstep(.35,.75,y.b);
    if(pa<=1||(pa==2&&vM.y<.25)){ // émail : chaque carreau posé un peu de travers, ondulations de cuisson
      vec2 c=floor(u*vec2(pa==2?8.:4.,4.)); sl+=(vec2(h21(c+1.),h21(c+9.))-.5)*.030+(vec2(vn(vM*23.),vn(vM*23.+40.))-.5)*.035*nearK; sR=clamp(y.g+.05+.06*vn(vM*9.),.05,.9); sF0=.055; }
    else if(pa==4||pa==5){ sR=.95; float fz=vn(vWP.xz*330.)*nearK; al*=(.80+.30*vn(vWP.xz*3.))*(.86+.28*fz); sSheen=al*.35; sl*=1.6; }
    else if(pa==6){ cav=mix(.45,1.,smoothstep(.1,.8,y.r)); al*=vec3(1.04,1.02,.98); sR=.85; }
    else if(pa==7){ sF0=.05; sR=y.g*.9; }
    else { al*=mix(vec3(1.),vec3(.86,.78,.66),vn(vWP.xz*1.7+vWP.y)*.6); if(sMet>.0) al=mix(al,vec3(1.,.70,.30)*(.55+.5*x.g),sMet); sR+=.08*vn(vWP.xz*30.+vWP.y*30.); }
    sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==5){                                        // bois laqué vert sombre
    float g=vn(vec2(vM.x*70.,vWP.y*2.5))*.6+vn(vec2(vM.x*220.,vWP.y*7.))*.4; al=mix(vec3(.014,.030,.024),vec3(.030,.056,.044),g); al=mix(al,vec3(.12,.075,.04),smoothstep(.80,.95,vn(vWP.xy*14.+vWP.z*9.))*.5); sl=vec2(g-.5,0.)*.05*nearK; sR=.30+.16*g; sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==6){                                        // velours rouge
    float n=vn3(vWP*9.)*.6+vn3(vWP*31.)*.4, z=vn3(vWP*420.)*nearK; al=vec3(.215,.008,.018)*(.65+.7*n)*(.85+.3*z); float fr=pow(1.-clamp(dot(gn,Vw),0.,1.),2.2); sSheen=vec3(.30,.020,.035)*fr*(.6+.6*n); sR=.92; sF0=.02; sN=normalize(gn+(vec3(n,vn3(vWP*9.+20.),vn3(vWP*9.+40.))-.5)*.25);
  } else if(mt==7){                                        // feuille d'or
    float n=vn3(vWP*24.), z=vn3(vWP*95.); al=mix(vec3(1.,.70,.31),vec3(1.,.80,.46),n)*mix(.42,1.,smoothstep(.0,.42,vOcc)); al=mix(al,vec3(.36,.10,.05),smoothstep(.74,.86,n*.7+z*.3)*.5); sMet=1.; sR=.17+.20*n+.05*z; sN=normalize(gn+(vec3(z,vn3(vWP*95.+20.),n)-.5)*.10);
  } else if(mt==8){ al=pa==1?vec3(.90,.92,.91):vec3(.93,.935,.95); sMet=1.; sR=pa==1?.015:.035+.03*vn3(vWP*40.);  // chrome, miroir
    if(pa==1){ sN=normalize(gn+(vec3(vn3(vWP*3.),vn3(vWP*3.+9.),vn3(vWP*3.+19.))-.5)*.004); al*=1.-.35*smoothstep(.55,.8,vn(vWP.xy*7.+vWP.z)*.5+vn(vWP.xy*31.+vWP.z)*.5)*smoothstep(.6,1.,vM.y); } }
  else if(mt==9){                                          // terre cuite patinée
    vec3 p=vWP*vec3(1.,1.,1.); vec4 a=textureGrad(uStone,vM*1.7,dx*1.7,dy*1.7), b=textureGrad(uStone,vM*.45+vA.z,dx*.45,dy*.45); float n=vn3(p*5.+vA.z)*.6+vn3(p*17.)*.4, h=vWP.y, turn=vn(vec2(h*160.,vA.z))*nearK;
    al=mix(vec3(.36,.125,.052),vec3(.60,.265,.130),a.b*.5+n*.5); al=mix(al,vec3(.70,.40,.24),smoothstep(.5,.9,b.b)*.35);
    float salt=smoothstep(.50,.78,b.b*.55+n*.55)*smoothstep(.75,.12,h); al=mix(al,vec3(.76,.70,.61),salt*.62);                         // sels blancs laissés par l'arrosage
    float damp=smoothstep(.20,.02,h+(n-.5)*.16); al*=mix(1.,.46,damp); al=mix(al,vec3(.075,.095,.030),smoothstep(.55,.8,vn3(p*8.+3.)+damp*.25)*damp*.7);   // humidité et mousse au pied
    al*=mix(.42,1.,smoothstep(.02,.55,vOcc)); sl=(a.rg-.5)*.55+(b.rg-.5)*.25+vec2(0.,turn-.5)*.10; sR=mix(.88,.62,damp); sF0=.035; sN=normalize(gn-(T*sl.x+Bt*sl.y));
  } else if(mt==10){ vec4 a=textureGrad(uStone,vM*vec2(3.,1.3),dx*vec2(3.,1.3),dy*vec2(3.,1.3)); al=mix(vec3(.075,.058,.040),vec3(.26,.215,.16),smoothstep(.2,.75,a.b)); al=mix(al,vec3(.16,.19,.09),smoothstep(.55,.8,vn3(vWP*6.))*.4); sl=(a.rg-.5)*vec2(1.6,.6); sR=.92; sN=normalize(gn-(T*sl.x+Bt*sl.y)); }
  else if(mt==11){ vec4 a=textureGrad(uStone,vM*2.6,dx*2.6,dy*2.6), b=textureGrad(uStone,vM*7.,dx*7.,dy*7.); al=mix(vec3(.022,.013,.008),vec3(.115,.070,.040),a.b*.6+b.b*.5); sl=(a.rg-.5)*1.6+(b.rg-.5)*1.3; sR=.96; sN=normalize(gn-(T*sl.x+Bt*sl.y)); cav=mix(.5,1.,b.b); }
  else if(mt==12){ float n=vn3(vWP*60.); al=mix(vec3(.36,.30,.23),vec3(.62,.57,.49),vn3(floor(vWP*25.)))*(.8+.3*n); sR=.75; }
  else if(mt==13){                                         // eau de la fontaine
    vec2 p=vWP.xz; float r=length(p), t=uTime; vec2 d=p/max(r,.01); float am=pa==1?.5:1.; float w=0.; w+=sin(r*(pa==1?70.:46.)-t*9.)*.05*exp(-r*(pa==1?2.:.7)); vec2 g=vec2(0.); for(int i=0;i<6;i++){ float a=float(i)*1.0472+.52; vec2 c=vec2(cos(a),sin(a))*.80, q=p-c; float l=length(q)+.01; g+=q/l*cos(l*62.-t*11.+float(i))*exp(-l*4.5)*.10*(pa==1?0.:1.); }
    g+=d*cos(r*46.-t*9.)*.03; g+=(vec2(vn(p*9.+t*.9),vn(p*9.-t*.8+7.))-.5)*.10+(vec2(vn(p*27.+t*1.7),vn(p*27.-t*1.5+7.))-.5)*.06; g+=ondes(vWP,t);
    sN=normalize(vec3(-g.x,1.,-g.y)); float caus=pow(1.-abs(vn(p*7.+g*3.+t*.5)*2.-1.),5.); al=mix(vec3(.10,.20,.19),vec3(.30,.42,.38),vn(p*3.+g*4.))*(.6+.7*caus); sR=.025; sF0=.04; }
  else if(mt==14){ vec3 m=textureGrad(uMarble,(vWP.xy+vWP.zz)*.7,(px.xy+px.zz)*.7,(py.xy+py.zz)*.7).rgb; al=mix(vec3(.040,.020,.018),vec3(.42,.35,.30),pow(clamp((1.-m.g)*1.35,0.,1.),2.6)); sR=.13; }
  else if(mt==15){ float c=floor(vM.x), h=h21(vec2(c,floor(vM.y*3.))); float n=vn3(vWP*14.); al=mix(vec3(.018,.085,.042),vec3(.060,.21,.105),h*.7+n*.3); al=mix(al,vec3(.36,.24,.14),smoothstep(.80,.9,n)*.7); sR=.16+.2*n; sF0=.055; float f=fract(vM.y*3.); cav=smoothstep(.0,.12,f); }
  else if(mt==16){ al=vec3(.018); sR=.5; }
  else if(mt==17){ if(pa==1){ al=vec3(.85,.83,.78)*(.8+.2*sin(vM.y*900.)); sR=.8; } else { float n=vn(vM*vec2(9.,12.)); al=mix(vec3(.80,.69,.48),vec3(.62,.47,.27),n*.5+.5*smoothstep(.38,.5,max(abs(vM.x-.5),abs(vM.y-.5)))); vec2 g=vec2(vM.x,vM.y*26.); float row=floor(g.y), in1=step(.12,vM.x)*step(vM.x,.88-.3*step(.8,h21(vec2(row,3.))))*step(.12,vM.y)*step(vM.y,.76); float s=vn(vec2(vM.x*70.+row*9.,g.y*2.2))*smoothstep(.32,.12,abs(fract(g.y)-.5)); al=mix(al,vec3(.05,.03,.025),in1*smoothstep(.45,.6,s)*.85); float seal=length((vM-vec2(.74,.86))*vec2(.76,1.))-.055-.006*vn(vM*60.); al=mix(al,vec3(.42,.02,.02),smoothstep(.006,.0,seal)); sR=.8; } }
  else if(mt==18){ float g=vn(vec2(vM.x*4.,vM.y*60.))*.6+vn(vec2(vM.x*9.,vM.y*190.))*.4; al=mix(vec3(.11,.050,.022),vec3(.25,.125,.055),g); if(pa==2){ float q=abs(fract((vWP.x+vWP.z)*2.2)-.5); vec3 pt=mix(vec3(.30,.035,.022),vec3(.035,.13,.085),step(.5,fract((vWP.x+vWP.z)*1.1))); al=mix(al,pt,.75); al=mix(al,vec3(.62,.40,.12),smoothstep(.035,.02,abs(q-.25))); } sR=.62; }
  else { // jardin : gravier clair le long du palais et des allées, terre et herbe
    vec2 p=vWP.xz; float b=max(abs(p.x)-10.8,abs(p.y)-23.), n=vn(p*.6)*.6+vn(p*2.3)*.4, pa1=smoothstep(.5,-.3,b+(n-.5)*.5); pa1=max(pa1,smoothstep(1.5,1.1,abs(p.x)+(n-.5)*.4)); vec4 a=textureGrad(uStone,p*.6,px.xz*.6,py.xz*.6);
    al=mix(mix(vec3(.10,.135,.040),vec3(.22,.21,.085),n*.6+a.b*.5),vec3(.58,.49,.36)*(.75+.4*a.b),pa1); sl=(a.rg-.5)*1.4; sR=.95; sN=normalize(gn-vec3(sl.x,0.,sl.y)); }
  sOcc=cav; diffuseColor.rgb=al;
`;
// porte : un vantail suit la matrice de son objet au lieu d'être fixe
export function palaceMaterial(S, Z, porte = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, S, Z);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aUv; attribute vec3 aMat; attribute vec3 aE; varying vec3 vWP,vWN,vE; varying vec2 vM; varying vec3 vA; varying float vOcc; uniform float uMean;`)
      .replace('#include <project_vertex>', `${porte ? 'vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;' : 'vWP=transformed; vWN=objectNormal;'} vM=aUv; vA=aMat; vE=aE*aE*16.; vOcc=clamp(dot(vE,vec3(.33))/uMean,0.,1.); vec4 mvPosition=viewMatrix*vec4(vWP,1.); gl_Position=projectionMatrix*mvPosition;`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP,vWN,vE; varying vec2 vM; varying vec3 vA; varying float vOcc; uniform vec3 uSunDir,uSunCol,uBoxA,uBoxB,uBoxP; uniform float uTime,uReflOn; uniform mat4 uReflM;
      uniform sampler2D uStone,uMarble,uRefl; uniform highp sampler2DArray uAlb,uAux; ${NOISE} ${SUN_SHADOW}
      uniform vec4 uRip[8]; // ondes faites par la main (gestes.js)
      vec2 ondes(vec3 P,float t){ vec2 g=vec2(0.); for(int i=0;i<8;i++){ float a=t-uRip[i].w; if(a<0.||a>3.2||abs(P.y-uRip[i].y)>.3) continue; vec2 d=P.xz-uRip[i].xz; float l=length(d)+1e-4, f=l-a*.62; g+=d/l*cos(f*52.)*exp(-f*f*(26./(1.+a*2.)))*exp(-a*1.25)/(1.+l*1.6)*.95; } return g; }
      vec3 sN,sSheen,sSSS; float sR,sMet,sF0,sRefl,sOcc;`)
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
      if(sRefl>0.&&uReflOn>.5){ // reflet exact du palais dans le sol poli
        vec4 rp=uReflM*vec4(vWP,1.); vec2 ru=rp.xy/rp.w*.5+.5; ru+=(viewMatrix*vec4(sN-gn,0.)).xy*vec2(1.1,2.2); vec3 rc=textureLod(uRefl,ru,1.+sR*9.).rgb*.65+textureLod(uRefl,ru,3.4).rgb*.35;
        float nv=clamp(dot(sN,Vw),0.,1.), F=.045+.955*pow(1.-nv,5.); reflectedLight.indirectSpecular=rc*F*sRefl*1.15; reflectedLight.indirectDiffuse*=1.-F; }`);
    sh.fragmentShader = f;
  };
  m.defines = { ...m.defines, ...S.__defs }; m.customProgramCacheKey = () => (porte ? 'vantail' : 'palais') + JSON.stringify(S.__defs); return m;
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
// ---------- cristal taillé ----------
export function crystalMaterial(S, cube, box) {
  return new THREE.ShaderMaterial({ uniforms: { ...S, uCube: { value: cube }, ...box }, vertexShader: `varying vec3 vP,vN; varying float vI; uniform float uTime; void main(){ vec4 p=instanceMatrix*vec4(position,1.); vI=fract(p.x*7.1+p.y*3.3+p.z*5.7); p.x+=sin(uTime*.9+vI*6.)*.0016; vP=p.xyz; vN=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `precision highp float; varying vec3 vP,vN; varying float vI; uniform samplerCube uCube; uniform vec3 uBoxP; uniform vec3 uLamp; uniform float uTime;
      vec3 e(vec3 d,float l){ return textureLod(uCube,d,l).rgb; }
      void main(){ vec3 V=normalize(vP-cameraPosition), N=normalize(vN); if(dot(N,V)>0.) N=-N; vec3 R=reflect(V,N); float F=.05+.95*pow(1.-max(0.,-dot(N,V)),5.);
        vec3 a=refract(V,N,1./1.50),b=refract(V,N,1./1.56),c=refract(V,N,1./1.62); vec3 N2=normalize(N*.4-cross(N,vec3(.3,1.,.2)));  a=reflect(a,N2); b=reflect(b,N2); c=reflect(c,N2);
        vec3 t=vec3(e(a,1.).r,e(b,1.).g,e(c,1.).b); vec3 L=normalize(uLamp-vP); float d=length(uLamp-vP); vec3 warm=vec3(1.,.76,.48);
        vec3 s=vec3(pow(max(dot(a,L),0.),18.),pow(max(dot(b,L),0.),18.),pow(max(dot(c,L),0.),18.))*3.2+pow(max(dot(R,L),0.),30.)*2.5; vec3 o=t*.9+e(R,1.)*F*1.4+warm*(s+.10)*(.5+vI)/(.4+d); gl_FragColor=vec4(o,1.); }` });
}
