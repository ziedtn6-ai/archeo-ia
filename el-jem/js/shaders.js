// Fonctions GLSL partagées, textures procédurales et ciel HDR.
import * as THREE from 'three';

export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
// ombre solaire douce : recherche d'occulteurs puis pénombre proportionnelle à leur distance (PCSS)
export const SUN_SHADOW = /* glsl */`
uniform highp sampler2D uShadow,uShadow2; uniform mat4 uShadowM,uShadowM2; uniform float uShadowTexel;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 vogel(int i,float n,float a){ float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996+a; return r*vec2(cos(t),sin(t)); }
// ombres mobiles des combattants, recalculées à chaque image
float moving(vec3 wp,vec3 n){
  vec3 c=(uShadowM2*vec4(wp+n*.022,1.)).xyz*.5+.5; if(any(lessThan(c,vec3(.01)))||any(greaterThan(c,vec3(.99)))) return 1.;
  float a=ign(gl_FragCoord.xy+3.)*6.2832,s=0.; for(int i=0;i<8;i++) s+=step(c.z-.0006,texture2D(uShadow2,c.xy+vogel(i,8.,a)*.0021).r); return s*.125;
}
float softShadow(vec3 wp, vec3 n, vec3 L){
  float nl=clamp(dot(n,L),0.,1.);
  vec3 c=(uShadowM*vec4(wp+n*(.05+.09*(1.-nl)),1.)).xyz*.5+.5;
  if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.)))) return 1.;
  float a=ign(gl_FragCoord.xy)*6.2832, z=c.z-.00012, b=0., m=0.;
  for(int i=0;i<BLOCK_N;i++){ float d=texture2D(uShadow,c.xy+vogel(i,float(BLOCK_N),a)*uShadowTexel*14.).r; if(d<z){ b+=d; m+=1.; } }
  float mv=moving(wp,n); if(m<.5) return mv;
  float pen=clamp((z-b/m)*SHADOW_RANGE*.013/SHADOW_WIDTH/uShadowTexel,1.1,16.)*uShadowTexel, s=0.;
  for(int i=0;i<PCF_N;i++) s+=step(z,texture2D(uShadow,c.xy+vogel(i,float(PCF_N),a+1.)*pen).r);
  return mv*s/float(PCF_N);
}
`;

const FS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
export class Pass {
  constructor(frag, uniforms = {}, extra = {}) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.u = uniforms; this.scene = new THREE.Scene(); const m = new THREE.Mesh(tri, this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, cam); }
}

// ---------- cartes de relief, normale et rugosité, calculées par bruit ----------
// rg : pente du relief, b : hauteur, a : rugosité
export function bakeDetail(renderer, kind, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const p = new Pass(/* glsl */`precision highp float; varying vec2 vUv;
  float hh(vec2 p,float per){ p=mod(p,per); p=fract(p*vec2(.1031,.1030)+.137); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y*17.13); }
  float n(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hh(i,per),hh(i+vec2(1,0),per),f.x),mix(hh(i+vec2(0,1),per),hh(i+vec2(1,1),per),f.x),f.y); }
  float fbm(vec2 p,float per,int o){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=o) break; s+=a*n(p,per); p*=2.; per*=2.; a*=.52; } return s; }
  float cell(vec2 p,float per){ vec2 i=floor(p),f=fract(p); float d=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=vec2(hh(i+g,per),hh(i+g+71.,per)); d=min(d,length(g+o-f)); } return d; }
  float H(vec2 u){
    #if KIND==0
      float w=fbm(u*6.,6.,3); float b=fbm(u*8.+w*0.,8.,7);
      vec2 wu=u+(vec2(fbm(u*9.,9.,4),fbm(u*9.+40.,9.,4))-.5)*.07; float pits=smoothstep(.30,.02,cell(wu*30.,30.))*smoothstep(.45,.72,fbm(u*6.+3.,6.,5));
      float fine=smoothstep(.3,.05,cell(u*70.,70.))*.35;
      float strata=fbm(vec2(u.x*3.,u.y*26.),1e4,1)*0.;
      return b*1.0-pits*.30-fine*.16+strata;
    #else
      float w=fbm(u*4.,4.,4);
      float r=sin((u.y*16.+w*3.2)*6.28318)*.5+.5; r=pow(r,1.5)*smoothstep(.35,.7,fbm(u*3.+7.,3.,3));
      return r*.32+fbm(u*32.,32.,5)*.42+smoothstep(.32,.05,cell(u*46.,46.))*.14*step(.62,hh(floor(u*46.),46.));
    #endif
  }
  void main(){ float e=1./SIZE; float h=H(vUv); vec2 g=vec2(H(vUv+vec2(e,0.))-H(vUv-vec2(e,0.)),H(vUv+vec2(0.,e))-H(vUv-vec2(0.,e)))/(2.*e);
    g*=KIND==0?.022:.022; float rough=KIND==0?mix(.98,.72,smoothstep(.35,.75,h)):mix(.96,.8,h);
    gl_FragColor=vec4(clamp(g*.5+.5,0.,1.),clamp(h,0.,1.),rough); }`, {}, { defines: { KIND: kind, SIZE: size.toFixed(1) } });
  p.render(renderer, rt); renderer.setRenderTarget(null); return rt.texture;
}

// marbre : r grandes veines, g réseau fin, b teinte des fragments d'une brèche, a ciment entre les fragments
export function bakeMarble(renderer, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  new Pass(/* glsl */`precision highp float; varying vec2 vUv;
  float hh(vec2 p,vec2 per){ p=mod(p,per); p=fract(p*vec2(.1031,.1030)+.137); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y*17.13); }
  float n(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hh(i,per),hh(i+vec2(1,0),per),f.x),mix(hh(i+vec2(0,1),per),hh(i+vec2(1,1),per),f.x),f.y); }
  float fbm(vec2 p,vec2 per,int o){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=o) break; s+=a*n(p,per); p*=2.; per*=2.; a*=.5; } return s; }
  float ridge(vec2 u,vec2 f,float w){ return smoothstep(w,0.,abs(n(u*f,f)-.5)); }
  void main(){
    vec2 u=vUv, w=vec2(fbm(u*4.+1.,vec2(4.),7),fbm(u*4.+21.,vec2(4.),7))-.5, k=u+w*.22, d=vec2(k.x+k.y,k.y-k.x*0.);
    // lits gris inclinés, dédoublés, d'épaisseur variable
    float mask=smoothstep(.36,.68,fbm(u*3.+5.,vec2(3.),4)), th=mix(.012,.085,fbm(u*5.+9.,vec2(5.),4)*mask*1.6);
    float v=ridge(d+w.yx*.03,vec2(5.,2.),th)*(.25+.75*mask); v=max(v,ridge(d+.37,vec2(9.,3.),th*.7)*.62*mask); v=max(v,.38*smoothstep(.45,.75,fbm(vec2(d.x*7.,d.y*2.)+w*2.,vec2(7.,2.),5))*mask); v*=.72+.5*fbm(u*24.,vec2(24.),4);
    float f=ridge(u+w*.34+.2,vec2(7.),.016)*.8; f=max(f,ridge(u+w.yx*.26+.6,vec2(13.),.020)*.55*smoothstep(.4,.6,n(u*6.,vec2(6.))));
    // brèche : fragments anguleux de tailles mêlées
    vec2 q=u+w*.13+(vec2(fbm(u*20.,vec2(20.),4),fbm(u*20.+9.,vec2(20.),4))-.5)*.035; q+=vec2(sin(6.28318*u.y*2.+w.x*9.),sin(6.28318*u.x*3.+w.y*9.))*.030; float id=0.,e=9.,d1=9.; vec2 c=q*9.,i=floor(c),fr=fract(c),mr=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=g+vec2(hh(i+g,vec2(9.)),hh(i+g+71.,vec2(9.)))*.95-fr; float l=dot(o,o); if(l<d1){ d1=l; mr=o; id=hh(i+g+37.,vec2(9.)); } }
    for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g=vec2(x,y),o=g+vec2(hh(i+g,vec2(9.)),hh(i+g+71.,vec2(9.)))*.95-fr; if(dot(mr-o,mr-o)>1e-5) e=min(e,dot(.5*(mr+o),normalize(o-mr))); }
    float cz=fbm(u*5.+3.,vec2(5.),4); float cem=smoothstep(.01+.42*smoothstep(.40,.72,cz),.0,e)*(.25+.75*smoothstep(.34,.6,cz)); float r2=ridge(u+w*.3+.4,vec2(17.),.05); cem=max(cem,r2*smoothstep(.5,.66,cz)*.8); id=clamp(id+(fbm(u*30.,vec2(30.),4)-.5)*.35*step(.13,id)*step(id,.86),0.,1.);
    gl_FragColor=clamp(vec4(v,f,id,cem),0.,1.); }`, {}).render(renderer, rt); renderer.setRenderTarget(null); return rt.texture;
}

// ---------- ciel HDR (équirectangulaire, demi-flottants) ----------
export function bakeSky(renderer, L, w, disc) {
  const rt = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false });
  rt.texture.mapping = THREE.EquirectangularReflectionMapping;
  new Pass(/* glsl */`precision highp float; varying vec2 vUv; uniform vec3 L; ${NOISE}
  float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<7;i++){ s+=a*vn(p); p=m*p+7.3; a*=.5; } return s; }
  float cov(vec2 p){ float big=vn(p*.32+3.1)*.6+vn(p*.8+9.)*.4; return smoothstep(.0,.34,fbm(p*1.15)+big*.62-.80); }
  void main(){
    float ph=(vUv.x-.5)*6.2831853, th=(vUv.y-.5)*3.14159265; vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));
    float y=max(d.y,0.), mu=dot(d,L);
    vec3 zen=vec3(.030,.125,.46), mid=vec3(.12,.33,.82), hor=vec3(.80,.80,.76);
    vec3 c=mix(mid,zen,pow(smoothstep(0.,.9,y),.6)); c=mix(c,hor,exp(-y*11.)*.80);
    c+=vec3(1.,.78,.5)*(pow(max(mu,0.),6.)*.08+pow(max(mu,0.),48.)*.45+pow(max(mu,0.),500.)*3.);
    if(d.y>.015){
      vec2 p=d.xz/(d.y+.10)*1.05+vec2(2.3,.7); float a=cov(p);
      if(a>.003){ vec2 s=L.xz/(L.y+.1)*.07; float o=0.; for(int i=1;i<=5;i++) o+=cov(p+s*float(i));
        float li=exp(-o*.62), sil=pow(max(mu,0.),8.)*(1.-a);
        vec3 k=mix(vec3(.42,.50,.66),vec3(2.05,1.84,1.52),li)+vec3(2.4,1.9,1.3)*sil; k=mix(k,hor*1.05,exp(-d.y*7.)*.75);
        c=mix(c,k,a*.95*smoothstep(.015,.10,d.y)); } }
    if(d.y<0.) c=mix(vec3(.62,.47,.30)*.8,hor,exp(d.y*26.));
    ${disc ? 'c+=vec3(1.,.88,.7)*900.*smoothstep(.99988,.99996,mu);' : ''}
    gl_FragColor=vec4(c,1.); }`, { L: { value: L } }).render(renderer, rt);
  renderer.setRenderTarget(null); return rt;
}

// ---------- matériaux physiques avec pierre procédurale ----------
export function patch(mat, S, { stone = false, leaf = false, crowd = false, body = false } = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, S);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform float uTime;
      ${stone ? 'attribute vec2 aUv; attribute vec4 aArch; attribute float aAO; varying vec2 vM; varying vec4 vA; varying float vO;' : ''}
      ${leaf ? 'attribute vec4 aLeaf; varying vec4 vL; varying float vT;' : ''} ${crowd ? 'attribute vec4 aWho; attribute float aSkin; varying vec4 vW; varying float vSk; uniform float uCheer;' : ''} ${body ? 'attribute vec2 aMat; varying vec2 vB; varying vec3 vR;' : ''}`)
      .replace('#include <project_vertex>', `
      ${stone ? 'vM=aUv; vA=aArch; vO=aAO;' : ''} ${body ? 'vB=aMat*vec2(.05,1./255.); vR=position;' : ''}
      vec4 wp4=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp4=instanceMatrix*wp4;
      #endif
      wp4=modelMatrix*wp4;
      ${leaf ? `vL=aLeaf; vT=position.y;
        float gust=.6+.4*sin(uTime*.45+wp4.x*.12); float amp=aLeaf.w>1.5?.05*position.y:.028;
        wp4.xyz+=vec3(sin(uTime*2.1+wp4.x*3.+aLeaf.x*6.),sin(uTime*2.7+aLeaf.y*6.)*.5,cos(uTime*1.8+wp4.z*3.))*amp*gust;` : ''}
      ${crowd ? `vW=aWho; vSk=aSkin; float ph=aWho.x*40.; float up=uCheer*step(aWho.y,.75); wp4.y+=up*(.28*smoothstep(.25,.5,position.y)+.10*abs(sin(uTime*5.+ph)))+.012*sin(uTime*1.3+ph)*position.y;
        wp4.xz+=(vec2(sin(uTime*.7+ph),cos(uTime*.9+ph*1.7))*.035+up*.05*sin(uTime*4.+ph))*position.y;` : ''}
      vWP=wp4.xyz; vec3 wn=objectNormal;
      #ifdef USE_INSTANCING
        wn=mat3(instanceMatrix)*wn;
      #endif
      vWN=normalize(mat3(modelMatrix)*wn);
      vec4 mvPosition=viewMatrix*wp4; gl_Position=projectionMatrix*mvPosition;`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uTime;
      ${NOISE} ${SUN_SHADOW}
      ${stone ? 'uniform sampler2D uStone; uniform sampler2D uSand; uniform sampler2D uMarble; varying vec2 vM; varying vec4 vA; varying float vO; vec3 sN; float sR; float sC;' : ''}
      ${leaf ? 'varying vec4 vL; varying float vT;' : ''} ${crowd ? 'varying vec4 vW; varying float vSk;' : ''} ${body ? 'varying vec2 vB; varying vec3 vR; uniform vec3 uCloth; float sR; float sM;' : ''} float sunVis; float sAO;`);
    if (stone) f = f.replace('#include <map_fragment>', STONE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sR;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);');
    else if (leaf) f = f.replace('#include <map_fragment>', `
        vec3 top=vL.w>1.5?mix(vec3(.42,.33,.14),vec3(.30,.31,.10),vL.x):vL.w>.5?mix(vec3(.07,.14,.035),vec3(.13,.19,.05),vL.x):mix(vec3(.085,.125,.045),vec3(.15,.18,.075),vL.x);
        if(!gl_FrontFacing&&vL.w<.5) top=mix(top,vec3(.34,.37,.28),.65);
        diffuseColor.rgb=top*(.75+.5*vL.y); sAO=vL.w>.5?.55:.7;`);
    else if (crowd) f = f.replace('#include <map_fragment>', `
        float q=vW.z; vec3 cl=q<.42?vec3(.78,.72,.62):q<.58?vec3(.62,.44,.24):q<.70?vec3(.46,.10,.055):q<.80?vec3(.52,.30,.09):q<.88?vec3(.10,.20,.30):q<.94?vec3(.20,.26,.11):vec3(.30,.05,.13);
        vec3 sk=mix(vec3(.42,.235,.14),vec3(.14,.070,.040),vW.w*vW.w); diffuseColor.rgb=vSk>1.5?vec3(.035,.022,.016):vSk>.5?sk:cl*(.8+.35*vW.y); sAO=.62;`);
    else if (body) f = f.replace('#include <map_fragment>', BODYFS).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sM;');
    else f = f.replace('#include <map_fragment>', '#include <map_fragment>\nsAO=1.;');
    f = f.replace('#include <lights_fragment_begin>', 'vec3 gN=normalize(vWN); if(!gl_FrontFacing) gN=-gN; ' + (leaf ? 'gN=dot(gN,uSunDir)<0.?-gN:gN;' : '') + ' sunVis=softShadow(vWP,gN,uSunDir);\n' +
      THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunVis;'));
    f = f.replace('#include <aomap_fragment>', `
      reflectedLight.indirectDiffuse*=sAO; reflectedLight.indirectSpecular*=mix(sAO*sAO,1.,metalnessFactor);
      ${stone ? `if(mt>6.5&&mt<7.5){ vec3 rr=reflect(-normalize(cameraPosition-vWP),gN); reflectedLight.indirectSpecular*=mix(vec3(.66,.50,.34)*mix(.55,1.,smoothstep(.1,-.4,rr.y)),vec3(1.),smoothstep(.35,.75,rr.y)); } // le marbre reflète les gradins et le sable, pas le ciel
      // lumière rebondie par le sable et la pierre ensoleillés
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.66,.38)*uSunCol*.05*(1.-.55*sAO)*sAO*(1.-.35*gN.y)*smoothstep(-6.,1.,vWP.y);` : ''}
      ${body ? `if(vB.x<.5){ // peau : la lumière diffuse sous la surface, le contour s'adoucit
        float wr=dot(gN,uSunDir); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.30,.16)*uSunCol*sunVis*.075*smoothstep(-.35,.15,wr)*smoothstep(.55,.05,wr); }
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.66,.38)*uSunCol*.05*sAO*(.6-.4*gN.y);` : ''}
      ${leaf ? `// translucidité : la lumière traverse la feuille
      vec3 Vw=normalize(cameraPosition-vWP); float thru=max(0.,-dot(normalize(vWN)*sign(dot(normalize(vWN),Vw)),uSunDir));
      float hal=pow(max(0.,dot(-Vw,uSunDir)),5.); vec3 tc=vL.w>1.5?vec3(.75,.52,.16):vec3(.42,.56,.07);
      float vein=1.-.35*smoothstep(.05,.0,abs(fract(vT*7.)-.5));
      reflectedLight.directDiffuse+=tc*uSunCol*sunVis*vein*(thru*.30+hal*.42)*.55;` : ''}`);
    sh.fragmentShader = f;
  };
  mat.defines = { ...mat.defines, ...S.__defs };
  mat.customProgramCacheKey = () => `${stone}${leaf}${crowd}${body}` + JSON.stringify(S.__defs);
  return mat;
}
const BODYFS = /* glsl */`
  float n1=vn3(vR*38.),n2=vn3(vR*150.),n3=vn3(vR*9.); sAO=vB.y; sM=0.;
  if(vB.x<.5){ diffuseColor.rgb*=(.82+.30*n3)*(.95+.10*n1); diffuseColor.rgb*=mix(vec3(1.),vec3(1.10,.86,.80),smoothstep(.55,.9,n1)*.5); diffuseColor.rgb*=mix(vec3(.62,.48,.42),vec3(1.),smoothstep(.25,.95,vB.y));
    float dirt=smoothstep(.55,.0,vR.y)*(.35+.5*n1); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.39,.23),dirt*.6); sR=mix(.38,.54,n1)+dirt*.3; }
  else if(vB.x<1.5){ float w=sin(vR.x*900.)*sin(vR.y*900.); diffuseColor.rgb=uCloth*(.72+.30*n3+.05*n1+.0*w)*mix(.45,1.,vB.y); if(vR.y<.775+.0*n1&&vR.y>.0) diffuseColor.rgb*=.9; sR=.92; }
  else if(vB.x<2.5){ diffuseColor.rgb=vec3(.20,.095,.042)*(.7+.6*n1); sR=.55; vec2 q=vec2(atan(vR.x,vR.z)*5.,(vR.y-1.045)*26.); if(abs(vR.y-1.045)<.05&&length(fract(q)-vec2(.5,0.)-vec2(0.,q.y-fract(q.y)*0.-0.)+vec2(0.,fract(q.y)-q.y*0.-fract(q.y)))<.23&&abs(q.y)<.3){ diffuseColor.rgb=vec3(.95,.62,.26); sM=1.; sR=.28; } }
  else if(vB.x<3.5){ diffuseColor.rgb=vec3(.62,.51,.36)*(.65+.35*n3+.2*n2); sR=.95; }
  else { diffuseColor.rgb=vec3(.93,.62,.29)*(.85+.25*n1); sM=1.; sR=.20+.22*n1; }
`;
const STONE = /* glsl */`
  vec3 gn=normalize(vWN); if(!gl_FrontFacing) gn=-gn;
  float mt=floor(vA.w+.5), dist=length(cameraPosition-vWP), nearK=smoothstep(60.,8.,dist);
  // repère tangent déduit de l'écran
  vec3 dp1=dFdx(vWP),dp2=dFdy(vWP); vec2 du1=dFdx(vM),du2=dFdy(vM);
  vec3 c2=cross(dp2,gn),c1=cross(gn,dp1); vec3 T=c2*du1.x+c1*du2.x, Bt=c2*du1.y+c1*du2.y; float iv=inversesqrt(max(max(dot(T,T),dot(Bt,Bt)),1e-20)); T*=iv; Bt*=iv;
  vec2 uvm=vM; if(mt>.5&&mt<2.5) { uvm=vWP.xz; T=vec3(1,0,0); Bt=vec3(0,0,1); }
  vec3 al; vec2 sl=vec2(0.); float hgt; sC=1.;
  if(mt<.5||(mt>4.5&&mt<6.5)){
    // parallaxe : le relief déplace la lecture de la matière selon le regard
    vec3 V=normalize(cameraPosition-vWP); vec2 vt=vec2(dot(V,T),dot(V,Bt))/max(.35,dot(V,gn));
    float h0=texture2D(uStone,uvm*.42).b; uvm+=vt*(h0-.5)*.035*nearK;
    vec4 a=texture2D(uStone,uvm*.42), b=texture2D(uStone,uvm*.115+.37), g=texture2D(uStone,uvm*1.9+.11);
    sl=(a.rg-.5)*2.+(b.rg-.5)*1.2+(g.rg-.5)*.9*nearK; hgt=a.b*.6+b.b*.4;
    float cavity=smoothstep(.22,.5,a.b); sC=mix(.74,1.,cavity);
    float jd=1., id=0.; vec2 jn=vec2(0.);
    if(mt<.5){
      vec2 q,cell; float ra=length(vA.xy)-vA.z;
      if(vA.z>.1&&vA.y>0.&&ra<.82){                       // claveaux rayonnants de l'arc
        float n=floor(3.14159*(vA.z+.4)/.52)+.0; float an=atan(vA.y,vA.x)/3.14159*n; cell=vec2(floor(an),7.); q=vec2((.5-abs(fract(an)-.5))*3.14159*(vA.z+ra)/n,min(ra,.82-ra)); 
        vec2 rd=normalize(vA.xy); jn=q.x<q.y?vec2(-rd.y,rd.x)*sign(.5-fract(an)):rd*sign(.41-ra);
      } else {                                              // assises de pierre de taille
        float cy=vM.y/.525, r=floor(cy); float bx=vM.x/1.18+h21(vec2(r,3.))*7.; cell=vec2(floor(bx),r);
        vec2 fq=vec2(fract(bx),fract(cy)); q=vec2((.5-abs(fq.x-.5))*1.18,(.5-abs(fq.y-.5))*.525);
        jn=q.x<q.y?vec2(sign(.5-fq.x),0.):vec2(0.,sign(.5-fq.y));
      }
      id=h21(cell+17.); jd=min(q.x,q.y); float w=.010+.030*b.b*step(.25,id)+.02*a.b, aa=fwidth(vM.y)+fwidth(vM.x)*.3;
      float j=smoothstep(w+aa,w*.35-aa*.2,jd)*clamp(.05/(aa+.02),0.,1.); float bev=smoothstep(w*3.2,w,jd)*nearK;
      sl+=jn*bev*1.0; sC*=1.-.62*j; sl+=(vec2(h21(cell),h21(cell+5.))-.5)*.16;
    }
    float seat=1.;
    if(mt>5.5){                                               // gradins : ombre sous chaque marche, joints verticaux
      float v=fract(vA.y/.42+1e-3), aa=fwidth(vA.y)/.42; seat=mix(mix(.30,1.,smoothstep(.0,.42,v))*mix(1.,1.22,smoothstep(.80,.93,v)),.82,smoothstep(.35,1.1,aa));
      float bx=vM.x/1.3+floor(vA.y/.42)*.37, w2=(.5-abs(fract(bx)-.5))*1.3; seat*=1.-.55*smoothstep(.035,.012,w2)*nearK; id=h21(vec2(floor(bx),floor(vA.y/.42)));
      sl.y+=smoothstep(.82,.98,v)*-.5*nearK;
    }
    // teintes ocre relevées sur les photos de référence
    float big=vn(uvm*.11+3.)*.6+vn(uvm*.31)*.4;
    al=mix(vec3(.50,.300,.140),vec3(.70,.475,.262),smoothstep(.15,.85,hgt*.7+id*.35)); al=mix(al,vec3(.60,.445,.285),big*.55);
    al*=(.86+.28*id)*seat;
    float streak=smoothstep(.52,.85,vn(vec2(vM.x*1.7,vM.y*.13))*.65+vn(vec2(vM.x*6.,vM.y*.3))*.35)*(1.-abs(gn.y));
    al=mix(al,al*vec3(.50,.47,.45),streak*WEAR); al=mix(al,al*1.12+vec3(.03,.03,.025),1.-WEAR/.62);                       // coulures sombres
    al=mix(al,vec3(.36,.31,.25),smoothstep(.45,.85,b.b+big*.2)*max(gn.y,0.)*.8*WEAR); // patine du dessus
    al=mix(al,vec3(.64,.45,.265),smoothstep(1.5,0.,vWP.y-hgt)*.5*step(-.5,vWP.y));  // sable remonté au pied
    sR=mix(.97,a.a,.8);
  } else if(mt<1.5){
    vec4 a=texture2D(uSand,uvm*.31), b=texture2D(uSand,uvm.yx*.071+.3), g=texture2D(uSand,uvm*1.7);
    sl=(a.rg-.5)*2.1+(b.rg-.5)*1.1+(g.rg-.5)*1.1*nearK; hgt=a.b;
    al=mix(vec3(.50,.335,.185),vec3(.70,.51,.31),smoothstep(.1,.75,a.b*.6+b.b*.5)); al*=.86+.28*vn(uvm*.23);
    float glint=step(.9965,h21(floor(uvm*170.)))*nearK*nearK; sR=mix(.95,.25,glint); al*=1.+glint*.8; sC=mix(.75,1.,smoothstep(.1,.4,a.b));
  } else if(mt<2.5){                                           // parvis pavé
    vec4 a=texture2D(uStone,uvm*.3), b=texture2D(uSand,uvm*.05); float r=length(uvm/vec2(74.,61.)); vec2 g=vec2(r*62.,atan(uvm.y,uvm.x)*180.); g.y+=.5*mod(floor(g.x),2.);
    vec2 q=.5-abs(fract(g)-.5); float far=smoothstep(130.,60.,dist), j=smoothstep(.09,.03,min(q.x,q.y))*far*smoothstep(1.62,1.5,r); hgt=a.b;
    al=mix(vec3(.56,.44,.31),vec3(.70,.585,.44),a.b*.6+h21(floor(g))*.4*far); al=mix(al,vec3(.60,.445,.28),smoothstep(1.5,1.7,r)*.8+b.b*.25); al*=1.-.4*j; sl=(a.rg-.5)*1.1*far; sR=.88;
    al*=.85+.3*vn(uvm*.045);
  } else if(mt<3.5){                                           // maisons chaulées
    vec2 q=fract(vec2(vM.x/3.1,vWP.y/3.1)); float w=step(.36,q.x)*step(q.x,.62)*step(.3,q.y)*step(q.y,.68)*step(abs(gn.y),.5);
    al=mix(vec3(.80,.755,.68),vec3(.10,.08,.06),w); if(gn.y>.5) al=vec3(.50,.21,.11); al=al*(.9+.2*vn(vM)); sR=.9; hgt=.5;
  } else if(mt>11.5){                                           // terre du pot : humide, grumeleuse, mêlée de paille
    vec2 q=vWP.xz; vec4 a=texture2D(uStone,q*1.3), b=texture2D(uSand,q*2.7), g=texture2D(uStone,q*5.); sl=(a.rg-.5)*3.+(g.rg-.5)*2.6; hgt=a.b; al=mix(vec3(.045,.028,.017),vec3(.17,.105,.060),a.b*.6+g.b*.4); float st=smoothstep(.62,.70,g.b)*step(.55,b.b); al=mix(al,vec3(.42,.31,.18),st*.6); sC=mix(.45,1.,smoothstep(.2,.55,g.b)); sR=.95;
  } else if(mt>10.5){                                           // terre cuite tournée, patinée par le soleil et l'arrosage
    float y=vM.y/1.1; vec4 a=texture2D(uStone,uvm*.55), b=texture2D(uStone,uvm*1.9+.2), g=texture2D(uStone,uvm*vec2(.35,4.)+.6); hgt=a.b;
    float tour=sin(y*420.+vn(uvm*3.)*5.)*.5+.5, band=smoothstep(.618,.628,y)*smoothstep(.752,.742,y);
    sl=(a.rg-.5)*.7+(b.rg-.5)*1.1*nearK; sl.y+=(tour-.5)*.12*nearK*(1.-band);
    al=mix(vec3(.43,.175,.085),vec3(.66,.345,.190),smoothstep(.2,.8,a.b*.55+g.b*.45)); al*=.90+.16*tour*nearK*(1.-band)+.10*vn(uvm*2.); al=mix(al,vec3(.30,.13,.075),smoothstep(.62,.8,b.b)*.5);
    float gd=smoothstep(.15,.21,y)*smoothstep(.55,.48,y), gc=fract(vM.x*20./3.14159265+.5)-.5, gk=smoothstep(.36,.5,abs(gc)); sl.x-=gd*gc*2.3; sl.x-=.8*cos(vM.x*46.6667+y*40.)*smoothstep(.985,1.01,y)*smoothstep(1.085,1.06,y); al*=1.-.55*gd*gk;   // godrons et bourrelet torsadé
    if(band>.0){                                               // frise de postes incisée dans l'argile fraîche
      float n=vM.x*32./3.76991, x=(fract(n)-.5)*.118, yy=(y-.685)*1.1; vec2 c=vec2(x+.008,yy); float r=length(c), an=atan(c.y,c.x); float sp=abs(fract((r-.0085*(an/6.2832))/.0170+.25)-.5)*.0170; float ln=smoothstep(.0044,.0018,sp)*step(r,.043); ln=max(ln,smoothstep(.004,.0018,abs(yy+.050-.016*smoothstep(.02,.059,x)))); ln*=band; float e=.0012;
      al=mix(al*1.05,al*vec3(.36,.30,.28),ln*.85); sC=1.-.35*ln; sl+=normalize(c+1e-4)*ln*.35*nearK; }
    float lime=smoothstep(.50,.78,a.b*.5+vn(vec2(vM.x*2.3,y*3.))*.55)*(smoothstep(.12,.5,y)*smoothstep(1.02,.7,y)*.7+.3*smoothstep(.9,1.05,y)); al=mix(al,vec3(.72,.60,.475),lime*.62);  // voile de calcaire
    float run=smoothstep(.56,.86,vn(vec2(vM.x*9.,y*.9))*.6+vn(vec2(vM.x*23.,y*2.))*.4)*smoothstep(.1,1.,y); al=mix(al,al*vec3(.42,.38,.34),run*.6);
    float wet=smoothstep(.36,.0,y-a.b*.14); al=mix(al,vec3(.60,.44,.27),wet*.60); al=mix(al,al*.55,smoothstep(.03,.0,abs(y-.10))*.7);
    sC*=mix(.55,1.,smoothstep(.15,.5,a.b)); sR=mix(.80,.96,lime);
  } else if(mt>9.5){                                            // tenture pourpre, galon doré
    float g=smoothstep(.08,.06,abs(vM.y-.09)); al=mix(vec3(.38,.018,.030),vec3(.80,.52,.16),g)*(.80+.14*vn(vM*vec2(75.,2.5))+.12*vn(vM*6.)+.08*sin(vM.y*700.)*nearK*nearK); sR=mix(.72,.4,g); hgt=.5;
  } else if(mt>8.5){                                            // terre cuite
    vec4 a=texture2D(uStone,uvm*.6); float c=abs(fract(vM.x*2.2)-.5); al=mix(vec3(.40,.145,.070),vec3(.60,.25,.125),a.b*.7+.3*h21(floor(vM*vec2(2.2,1.6))))*mix(.6,1.,smoothstep(.02,.16,c)); sl=(a.rg-.5)*1.2; sR=.85; hgt=a.b;
  } else if(mt>7.5){                                            // bois
    vec4 a=texture2D(uStone,vec2(vM.x*.22,vM.y*2.6)); float p=vM.y/.24, e=.5-abs(fract(p)-.5); al=mix(vec3(.13,.070,.034),vec3(.34,.20,.105),a.b*.8+.3*h21(vec2(floor(p),2.)))*mix(.35,1.,smoothstep(.02,.09,e)); sl=(a.rg-.5)*vec2(.6,2.); sR=.7; hgt=a.b;
  } else if(mt>6.5){                                            // marbres polis : plaques sciées, veines continues, moulures en relief
    vec2 p=abs(gn.y)>.5?vWP.xz:vM, gx=dFdx(p)/2.4, gy=dFdy(p)/2.4; float slab=0., m=9., wall=0., col=0.; vec2 jd=vec2(0.);
    if(abs(gn.y)<.5&&abs(vA.x)+abs(vA.y)>1e-4&&vM.y<3.25){ // mur de l'arène : une plaque tous les 2,20 m, posées en miroir deux à deux
      wall=1.; float k=vM.x/2.2; slab=floor(k); float fx=fract(k); vec2 q=vec2((.5-abs(fx-.5))*2.2,min(vM.y-.46,2.98-vM.y)); m=min(q.x,q.y); jd=q.x<q.y?vec2(sign(.5-fx),0.):vec2(0.,sign(1.72-vM.y));
      p=vec2(mod(slab,2.)<.5?fx*2.2:2.2-fx*2.2,vM.y)+vec2(h21(vec2(floor(slab*.5),3.)),h21(vec2(floor(slab*.5),8.)))*7.; if(m>.40) col=mod(slab,4.)<.5?1.:mod(slab,4.)>1.5&&mod(slab,4.)<2.5?2.:0.; }
    vec4 a=textureGrad(uMarble,p/2.4,gx,gy), b=textureGrad(uStone,p*.21+.4,gx*.504,gy*.504), g=textureGrad(uMarble,p*1.35+.3,gx*3.24,gy*3.24);
    vec3 wht=mix(vec3(.60,.585,.56),vec3(.80,.765,.70),smoothstep(.25,.7,b.b)); wht=mix(wht,vec3(.27,.285,.315),a.r*.80); wht=mix(wht,vec3(.55,.44,.31),a.g*.34); wht*=.95+.08*g.b;
    al=wht; sR=.16+.10*b.b;
    if(wall>.5){
      if(col>1.5){ float tn=a.b*.38+b.b*.55+g.r*.1; al=mix(vec3(.56,.31,.115),vec3(.80,.60,.34),smoothstep(.15,.80,tn)); al=mix(al,vec3(.82,.71,.53),smoothstep(.62,.85,tn)*.6); al=mix(al,vec3(.30,.095,.065),a.a*.80); al=mix(al,vec3(.40,.17,.10),g.g*.30); al=mix(al,vec3(.86,.78,.64),a.r*.45); al*=.82+.3*b.b; }                  // jaune antique de Chemtou
      else if(col>.5){ al=mix(vec3(.025,.060,.045),vec3(.085,.175,.125),a.b*.6+g.b*.4); al=mix(al,vec3(.36,.42,.36),step(.92,g.b)*.6); al=mix(al,vec3(.012,.020,.018),max(step(a.b,.12),step(g.b,.10))*.75); al=mix(al,vec3(.13,.24,.18),a.a*.55); al=mix(al,vec3(.62,.68,.60),max(a.g,a.r)*.35); al*=.75+.45*b.b; }   // vert antique
      float fr=step(.10,m)*step(m,.24), pl=step(vM.y,.44);
      if(fr+pl>.5){ vec2 c=p*85., i=floor(c), o=vec2(h21(i),h21(i+31.))-.5; float far=smoothstep(6.,2.,dist), s=smoothstep(.34,.20,length((fract(c)-.5-o*.4)*vec2(1.,1.+h21(i+5.))))*step(.62,h21(i+77.))*(.35+.65*h21(i+9.));
        al=mix(vec3(.150,.034,.042),vec3(.235,.066,.070),b.b)*(.85+.3*g.b); al=mix(al,vec3(.44,.24,.225),mix(.09,s*.60,far)); sR=.20; }                                       // porphyre moucheté
      // profil des moulures : arêtes chanfreinées qui accrochent la lumière, joints creusés
      float aa=max(fwidth(vM.y),.003), nk=clamp(.02/aa,0.,1.); 
      #define EDGE(e) (smoothstep(.016+aa,.0,abs(m-(e))))
      sl+=jd*nk*(1.5*EDGE(.106)-1.5*EDGE(.234)+(col>.0||m>.36&&mod(slab,2.)<.5?1.1*(EDGE(.392)-EDGE(.418)):0.));
      float py=vM.y; sl.y+=nk*(-1.6*smoothstep(.02+aa,0.,abs(py-.435))+.8*smoothstep(.012,0.,abs(py-.30)));
      float gr=max(max(smoothstep(.010+aa,.0,abs(m-.093)),smoothstep(.010+aa,0.,abs(m-.248))),smoothstep(.006+aa*.6,.0,m)*step(-.01,m))*clamp(.012/aa,0.,1.); gr=max(gr,smoothstep(.012+aa,0.,abs(py-.455))*.8);
      al=mix(al,vec3(.10,.072,.045),gr*.72); sR=mix(sR,.8,gr); al*=.90+.2*h21(vec2(slab,4.));
      // usage : coulures sous le couronnement, éraflures, poussière de l'arène au pied
      float run=smoothstep(.55,.9,vn(vec2(vM.x*5.,vM.y*.35))*.6+vn(vec2(vM.x*17.,vM.y*.8))*.4)*smoothstep(1.2,3.1,py); al=mix(al,al*vec3(.62,.55,.46),run*.55); sR+=run*.2;
      float du=smoothstep(1.15,.0,py-b.b*.55+.12)*(.35+.65*b.b); al=mix(al,vec3(.60,.43,.255),du*.62); sR=mix(sR,.9,du*.8); sl+=(b.rg-.5)*(.05+.35*du);
    } else { float gm=smoothstep(.42,.75,b.b); al*=mix(.86,1.,gm); sR+=.10*(1.-gm); if(abs(gn.y)>.5){ al=mix(al,vec3(.58,.45,.31),.22+.3*b.b); sR=.55; } sl+=(b.rg-.5)*.12; }
    hgt=.5; sC=1.;
  } else {                                                      // écorce
    vec4 a=texture2D(uStone,vec2(vM.x*2.6,vM.y*.55)); sl=(a.rg-.5)*vec2(4.,1.4); hgt=a.b; al=mix(vec3(.105,.082,.060),vec3(.36,.305,.240),smoothstep(.2,.7,a.b)); sR=.95; sC=mix(.5,1.,smoothstep(.2,.5,a.b));
  }
  sN=normalize(gn-(T*sl.x+Bt*sl.y)*.55); sAO=vO*sC; diffuseColor.rgb=al*mix(.8,1.,sC);
`;
