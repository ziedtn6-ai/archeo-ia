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

