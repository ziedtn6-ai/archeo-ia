// Rendu différé léger : occlusion ambiante, brouillard volumétrique, flou de mouvement, halo, étalonnage.
import * as THREE from 'three';
import { Pass, NOISE } from './shaders.js';

export class Post {
  constructor(renderer, S, tier) {
    this.r = renderer; this.tier = tier; const u = v => ({ value: v });
    const HF = THREE.HalfFloatType, o = { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: HF, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.half = new THREE.WebGLRenderTarget(4, 4, { ...o, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.b = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, o));
    this.shared = { uDepth: u(this.main.depthTexture), uInv: u(new THREE.Matrix4()), uCam: u(new THREE.Vector3()), uNear: u(.1), uFar: u(1200), uRes: u(new THREE.Vector2()), uFrame: u(0), uDensity: u(1), uExp: u(1), uTime: S.uTime, uSunDir: S.uSunDir, uSunCol: S.uSunCol };
    const COMMON = `precision highp float; varying vec2 vUv; uniform highp sampler2D uDepth; uniform mat4 uInv; uniform vec3 uCam,uSunDir,uSunCol; uniform float uNear,uFar,uFrame,uDensity,uTime,uExp; uniform vec2 uRes;
      float lin(float z){ return uNear*uFar/(uFar-z*(uFar-uNear)); }
      vec3 wpos(vec2 uv,float z){ vec4 p=uInv*vec4(vec3(uv,z)*2.-1.,1.); return p.xyz/p.w; }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
    // r : lumière diffusée par la poussière éclairée, g : occlusion ambiante, b : profondeur
    this.vol = new Pass(`${COMMON} ${NOISE} uniform highp sampler2D uShadow; uniform mat4 uShadowM;
      uniform float uShaft;
      float beam(vec3 q){ vec3 a=normalize(cross(uSunDir,vec3(0.,1.,0.))), b=cross(a,uSunDir); vec2 p=vec2(dot(q,a),dot(q,b))*uShaft; float n=vn(p+vec2(uTime*.05,0.))*.62+vn(p*2.7+vec2(4.,-uTime*.07))*.38; return .22+2.5*smoothstep(.46,.74,n); }
      void main(){ vec2 U=(floor(gl_FragCoord.xy)*2.+.5)/uRes;   // centre exact d'un pixel : sinon des rayures apparaissent sur les murs

        float z=texture2D(uDepth,U).r, d=lin(z); vec3 P=wpos(U,z), ray=P-uCam; float len=length(ray); vec3 dir=ray/len; float j=ign(gl_FragCoord.xy+5.588*mod(uFrame,8.));
        float mx=min(len,62.), sh=0., tau=0., st=0.;
        for(int i=0;i<STEPS;i++){ float a=(float(i)+j)/float(STEPS); a*=a; float b=2.*(float(i)+j)/float(STEPS)/float(STEPS)*mx; vec3 q=uCam+dir*a*mx;
          vec3 c=(uShadowM*vec4(q,1.)).xyz*.5+.5; float lit=step(c.z-.0002,texture2D(uShadow,c.xy).r)*step(abs(c.x-.5),.5)*step(abs(c.y-.5),.5);
          float n=vn3(q*.16+vec3(uTime*.12,-uTime*.03,uTime*.07)); float den=.0112*exp(-max(q.y,0.)/30.)*(.35+1.5*n*n)*uDensity; 
          sh+=lit*den*b*exp(-tau)*(lit>0.?beam(q):0.); tau+=den*b*.6; }
        float ao=1.;
        if(z<1.&&d<90.){ vec2 px=1./uRes; vec3 r=wpos(U+vec2(px.x,0.),texture2D(uDepth,U+vec2(px.x,0.)).r)-P, l=P-wpos(U-vec2(px.x,0.),texture2D(uDepth,U-vec2(px.x,0.)).r);
          vec3 t=wpos(U+vec2(0.,px.y),texture2D(uDepth,U+vec2(0.,px.y)).r)-P, b=P-wpos(U-vec2(0.,px.y),texture2D(uDepth,U-vec2(0.,px.y)).r);
          vec3 N=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(t,t)<dot(b,b)?t:b)); float R=.55, sr=clamp(R*uRes.y*.75/d,3.,90.), o=0.;
          for(int i=0;i<AO_N;i++){ float q=(float(i)+.5)/float(AO_N), an=float(i)*2.39996+j*6.2832; vec2 uv=U+vec2(cos(an),sin(an))*q*sr*px; uv=(floor(uv*uRes)+.5)/uRes; vec3 v=wpos(uv,texture2D(uDepth,uv).r)-P; float vv=dot(v,v);
            o+=max(0.,dot(v,N)-.012*d*.12-.015)/(vv+.03)*sqrt(vv+.0001)*smoothstep(R*R*2.2,0.,vv); }
          ao=clamp(1.-1.5*o/float(AO_N),0.,1.); ao=mix(ao,1.,max(smoothstep(40.,90.,d),smoothstep(.95,.70,d))); }
        gl_FragColor=vec4(sh,ao,d,st); }`, { ...this.shared, uShadow: S.uShadow, uShadowM: S.uShadowM, uShaft: u(.34) }, { defines: { STEPS: tier.steps, AO_N: tier.ao } });
    this.bright = new Pass(`precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*2.; vec3 s=min(texture2D(t,vUv+o*px).rgb,vec3(40.)); c+=s*smoothstep(1.6,4.,max(s.r,max(s.g,s.b))); } gl_FragColor=vec4(c*.25,1.); }`, { t: u(null), px: u(new THREE.Vector2()) });
    this.blur = new Pass(`precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*.2; c+=(texture2D(t,vUv+px*1.4).rgb+texture2D(t,vUv-px*1.4).rgb)*.2; c+=(texture2D(t,vUv+px*3.3).rgb+texture2D(t,vUv-px*3.3).rgb)*.13; c+=(texture2D(t,vUv+px*5.5).rgb+texture2D(t,vUv-px*5.5).rgb)*.07; gl_FragColor=vec4(c,1.); }`, { t: u(null), px: u(new THREE.Vector2()) });
    this.comp = new Pass(`${COMMON} ${NOISE} uniform highp sampler2DArray uAlb; uniform sampler2D uColor,uVol,uB1,uB2,uVideo; uniform mat4 uPrev; uniform vec2 uHalf,uVidScale; uniform float uRay,uShutter,uReveal,uHasVideo,uVidK,uAspect,uTrans;
      vec3 cam2(vec2 uv){ if(uHasVideo>.5) return texture2D(uVideo,(uv-.5)*uVidScale+.5).rgb; vec2 a=(uv-.5)*vec2(uAspect,1.); return vec3(.80,.63,.42)*(.42+.30*vn(a*3.+uTime*.05)+.16*vn(a*19.)); }
      float luma(vec2 uv){ return dot(cam2(uv),vec3(.3,.59,.11)); }
      // l'image réelle devient un mur de carreaux à étoile : joints d'or au passage de l'onde, puis les carreaux tombent en pluie
      vec3 lum(vec3 a,vec3 b){ return a+(1.-clamp(a,0.,1.))*(1.-exp(-b*1.3)); }
      vec3 passage(vec3 c){
        vec2 a=(vUv-.5)*vec2(uAspect,1.); const float T=.085; float r=length(a), front=uTrans*2.9-.12, asp=max(1.,uAspect); vec3 G=vec3(1.,.74,.36);
        float best=9.; vec3 o=c; vec2 g0=floor(a/T);
        for(int y=-1;y<=3;y++) for(int x=-1;x<=1;x++){
          vec2 id=g0+vec2(float(x),float(y)), ce=(id+.5)*T; float h=h21(id+7.3), h2=h21(id+41.);
          float k=clamp((uTrans-(.36+.33*length(ce)/asp+.17*h))/.17,0.,1.); if(k>=1.||k>=best) continue; float e=k*k;
          vec2 q=a-ce+vec2((h2-.5)*-.03*e,T*3.*e); float on=smoothstep(0.,.10,front-length(ce)), an=(h-.5)*.13*on+(h2-.5)*4.*e, z=1.-.88*e; q=mat2(cos(an),-sin(an),sin(an),cos(an))*q/z; float tilt=cos(e*2.6*(h2>.5?1.:-1.)); q.y/=max(.15,abs(tilt));
          vec2 b=T*.5-abs(q); float m=min(b.x,b.y); if(m<0.){ if(k>0.||x!=0||y!=0) continue; m=0.; } best=k;
          vec3 v=cam2((ce+q)/vec2(uAspect,1.)+.5), t=cam2(ce/vec2(uAspect,1.)+.5)*.6+(cam2((ce+vec2(T*.25))/vec2(uAspect,1.)+.5)+cam2((ce-vec2(T*.25))/vec2(uAspect,1.)+.5))*.2;
          { vec2 w=abs(q)/T; float sq=max(w.x,w.y), di=(w.x+w.y)*.7071, S0=min(sq,di), S1=max(sq,di), et=S0-.335; vec3 co=h2<.25?vec3(.10,.30,.25):h2<.5?vec3(.50,.16,.12):h2<.75?vec3(.13,.22,.42):vec3(.74,.55,.24);   // étoile à huit branches : l'image réelle au centre, la faïence autour
            vec3 im=pow(t,vec3(.86))*1.12*(.9+.18*h); im=mix(mix(im,v,.45),co,smoothstep(.012,-.012,S1-.13)); vec3 fa=mix(vec3(.91,.88,.80),co*1.05,step(.44,S1)*step(sq,.47)); t=mix(im,fa,smoothstep(-.006,.006,et)); t=mix(t,vec3(.90,.70,.32),smoothstep(.020,.012,abs(et))); }
          t*=.95+.10*vn(q*420.+id*9.); float gl=smoothstep(.55,1.,sin(h*60.+uTime*2.2+r*5.))*.12; t+=gl; float jw=T*.022, bev=smoothstep(jw*2.6,jw,m)*sign(q.y-q.x*.4); t*=1.+.26*bev; t*=mix(1.,.5+.7*max(0.,tilt),smoothstep(0.,.25,k));
          t=mix(t,vec3(.27,.23,.18),smoothstep(jw+.0008,jw-.0008,m)*step(k,.001)*on); if(k>.001&&m<jw){ best=9.; continue; }
          vec3 s=mix(v,t,on); s=lum(s,G*(exp(-pow((front-length(ce)-.02)/.05,2.))*(.55+.9*smoothstep(jw*1.6,.0,m)))); o=s; }
        float n=vn(a*7.+vec2(0.,-uTime*.8))*vn(a*23.+vec2(uTime*.4,-uTime*1.7)), pu=smoothstep(.34,.50,uTrans)*smoothstep(1.,.66,uTrans); o=lum(o,G*pu*(n*n*.6+.03)*smoothstep(.02,.25,uTrans*1.6-.5-r*.5));
        return mix(o,c,smoothstep(.95,1.,uTrans)); }
      vec3 vol(vec2 uv,float d){ vec2 b=uv*uHalf-.5, i=floor(b); vec3 s=vec3(0.); float w=0.; for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec4 v=texture2D(uVol,(i+vec2(x,y)+.5)/uHalf); vec2 q=(i+vec2(x,y)-b)*.5; float k=exp(-dot(q,q))*(1./(.02+abs(v.b-d)/d)); s+=v.rga*k; w+=k; } return s/w; }
      vec3 aces(vec3 x){ x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.); }
      void main(){
        float z=texture2D(uDepth,vUv).r, d=lin(z); vec3 P=wpos(vUv,z);
        // flou de mouvement : position du même point à l'image précédente
        vec4 pp=uPrev*vec4(P,1.); vec2 vel=(vUv-(pp.xy/pp.w*.5+.5))*uShutter; float vl=length(vel); vel*=min(1.,.05/max(vl,1e-5))*step(.75,d); vl*=step(.75,d);
        vec3 c=vec3(0.); if(vl>.0008){ float j=ign(gl_FragCoord.xy); for(int i=0;i<9;i++) c+=min(texture2D(uColor,vUv+vel*((float(i)+j)/9.-.5)).rgb,vec3(60.)); c/=9.; } else c=texture2D(uColor,vUv).rgb;
        vec3 v=vol(vUv,d); if(z<1.) c*=mix(vec3(v.g*v.g),vec3(v.g),vec3(.75,.55,.45));
        vec3 dir=normalize(P-uCam); float mu=dot(dir,uSunDir), T=exp(-min(d,900.)*.00125);
        vec3 haze=mix(vec3(.50,.62,.76),vec3(1.05,.92,.74),pow(max(mu,0.)*.5+.5,6.)); if(z<1.) c=mix(haze*mix(1.,.62,smoothstep(200.,900.,d)),c,mix(1.,max(T,.22),smoothstep(30.,110.,d))); c=mix(c,vec3(.52,.47,.40)*.9,1.-exp(-v.b*.55));
        float g=.62, ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.25+.10*uRay; { // faisceaux : ils partent tous du soleil, bougent avec le visiteur et s'arrêtent dans l'ombre
          vec3 ra=normalize(cross(uSunDir,vec3(0.,1.,0.))), rb=cross(ra,uSunDir), rd=normalize(P-uCam); vec2 rq=vec2(dot(rd,ra),dot(rd,rb)); float rl=length(rq); rq/=max(rl,1e-4);
          vec2 ro=vec2(dot(uCam,ra),dot(uCam,rb))*.22; float rn=vn(rq*5.5+ro+uTime*.03)*.6+vn(rq*15.+ro*2.-uTime*.05)*.4;
          v.r*=mix(1.,.30+3.4*smoothstep(.47,.74,rn),smoothstep(.02,.22,rl)*smoothstep(.9,6.,d)); }
        c+=v.r*uRay*uSunCol*vec3(1.,.80,.56)*ph*(z<1.?.33:.16);
        c+=texture2D(uB1,vUv).rgb*.13+texture2D(uB2,vUv).rgb*.20;
        c=aces(c*uExp); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.10);
        vec2 q=vUv-.5; c*=1.-dot(q,q)*.42; c=pow(c,vec3(1./2.2));
        // passage du réel au monument : la poussière dévore l'image de la caméra
        if(uReveal<1.){ vec2 a=(vUv-.5)*vec2(uAspect,1.); float n=vn(a*5.+uTime*.3)*.55+vn(a*14.-uTime*.5)*.28+vn(a*46.)*.17, e=n*.75+length(a)*.42; float t=uReveal*1.35-.08, k=smoothstep(t+.02,t-.02,e), rim=smoothstep(.16,.0,abs(e-t))*step(.001,uReveal);
          vec3 real=uHasVideo>.5?texture2D(uVideo,(vUv-.5)*uVidScale+.5).rgb*uVidK:vec3(.93,.82,.66)*.12; c=mix(real,c,k)+vec3(1.,.74,.42)*rim*rim*(.35+.9*n); }
        if(uTrans<1.) c=passage(c);
        c+=(ign(gl_FragCoord.xy+uFrame*3.1)-.5)*.018; gl_FragColor=vec4(c,1.); }`,
      { ...this.shared, uAlb: S.uAlb, uColor: u(this.main.texture), uVol: u(this.half.texture), uB1: u(this.b[0].texture), uB2: u(this.b[2].texture), uVideo: u(null), uHasVideo: u(0), uVidK: u(1), uVidScale: u(new THREE.Vector2(1, 1)), uPrev: u(new THREE.Matrix4()), uHalf: u(new THREE.Vector2()), uShutter: u(.5), uRay: u(1.5), uReveal: u(1), uTrans: u(1), uAspect: u(1) });
    this.prev = new THREE.Matrix4(); this.first = true;
  }
  resize(w, h) {
    this.main.setSize(w, h); const H = [Math.ceil(w / 2), Math.ceil(h / 2)]; this.half.setSize(...H); this.shared.uRes.value.set(w, h); this.comp.u.uHalf.value.set(...H); this.comp.u.uAspect.value = w / h;
    [4, 4, 16, 16].forEach((k, i) => this.b[i].setSize(Math.ceil(w / k), Math.ceil(h / k))); this.first = true;
  }
  render(scene, fx, cam, dt) {
    const r = this.r, s = this.shared, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    r.setRenderTarget(this.main); r.autoClear = true; r.render(scene, cam); r.autoClear = false; r.render(fx, cam);
    s.uInv.value.copy(vp).invert(); s.uCam.value.setFromMatrixPosition(cam.matrixWorld); s.uNear.value = cam.near; s.uFar.value = cam.far; s.uFrame.value = (s.uFrame.value + 1) % 64;
    this.vol.render(r, this.half);
    const px = (rt, x, y) => [x / rt.width, y / rt.height], B = this.b, go = (p, t, v, out) => { p.u.t.value = t; p.u.px.value.set(...v); p.render(r, out); };
    go(this.bright, this.main.texture, px(this.main, 1, 1), B[1]); go(this.blur, B[1].texture, px(B[1], 1, 0), B[0]); go(this.blur, B[0].texture, px(B[0], 0, 1), B[1]); go(this.blur, B[1].texture, px(B[1], 2, 0), B[0]);
    go(this.blur, B[0].texture, px(B[0], 2, 2), B[3]); go(this.blur, B[3].texture, px(B[3], 1, 0), B[2]); go(this.blur, B[2].texture, px(B[2], 0, 1), B[3]); go(this.blur, B[3].texture, px(B[3], 1, 1), B[2]);
    this.comp.u.uPrev.value.copy(this.first ? vp : this.prev); this.comp.u.uShutter.value = Math.min(1, .5 * (1 / 60) / Math.max(dt, .004) + .25); this.first = false;
    this.comp.render(r, null); this.prev.copy(vp); r.autoClear = true;
  }
}
