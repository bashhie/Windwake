import * as THREE from 'three';
import {waves} from './simulation.js';

const sky = /* glsl */`
uniform sampler2D horizon;
uniform vec3 sun;
const vec3 sunlight = vec3(1.,.56,.22);
vec3 air(vec3 dir,float lod){
  float angle=atan(dir.x,-dir.z);
  vec2 uv=vec2(.5+angle*.15915494,asin(clamp(dir.y,0.,1.))*.63661977);
  return exp2(textureLod(horizon,uv,lod).rgb*18.-10.);
}`;

function fan(){
  // Concentric rings keep centimetre resolution near the rider and reach the horizon.
  const n=740,m=342, vertices=[], indices=[];
  for(let j=0;j<=m;j++){
    const s=j/m, r=.02+6*s+34*s**3+137*s**8+2100*s**35;
    for(let i=0;i<n;i++){
      const a=(i/n-.5)*Math.PI*2,theta=a-.59*Math.sin(a);
      vertices.push(Math.sin(theta)*r,0,-Math.cos(theta)*r);
      if(j>0){
        const p=j*n+i,q=j*n+(i+1)%n;
        indices.push(p-n,q-n,p,p,q-n,q);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  return g;
}

const vertex = /* glsl */`
uniform vec4 wave[${waves.length}];
uniform vec2 phase[${waves.length}];
varying vec3 P,N;
varying float compression, shade;
void main(){
  vec2 p=position.xz;
  float distance=length(p);
  vec3 q=position,dx=vec3(1.,0.,0.),dz=vec3(0.,0.,1.);
  float shelter=0.;
  for(int i=0;i<${waves.length};i++){
    vec4 w=wave[i];
    float a=dot(p,w.xy)+phase[i].x;
    float amp=w.z*(1.-smoothstep(105.,460.,distance*w.w));
    vec2 d=w.xy/w.w;
    float s=amp*sin(a),c=amp*cos(a);
    q+=vec3(d.x*c*phase[i].y,s,d.y*c*phase[i].y);
    vec3 deriv=vec3(-d.x*s*phase[i].y,c,-d.y*s*phase[i].y);
    dx+=deriv*w.x;
    dz+=deriv*w.y;
    shelter+=(s+c*dot(d,vec2(-.5,-.86)))*w.w;
  }
  shade=smoothstep(-.15,.115,shelter);
  compression=1.-dx.x*dz.z+dx.z*dz.x;
  N=cross(dz,dx);
  P=q;
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}`;

const fragment = /* glsl */`
${sky}
uniform sampler2D chop,foam;
uniform vec2 offset,forward;
uniform float time,impact,wind;
varying vec3 P,N;
varying float compression, shade;
void main(){
  vec3 view=cameraPosition-P;
  float dist=length(view);
  view/=dist;
  vec2 p=P.xz+offset;
  vec2 u=p+vec2(.34,.11)*P.y;
  vec2 t=time*vec2(1.,.21);
  mat2 rot=mat2(.821,.571,-.571,.821);
  vec3 a=texture(chop,(u-t*1.42)/11.9).rgb-.5;
  vec3 b=texture(chop,(rot*u-t*.99)/6.13).rgb-.5;
  vec3 c=texture(chop,(u-t*.63+.036*a.rg)/2.39).rgb-.5;
  vec3 d=texture(chop,(rot*u-t*.41+.018*b.rg)/.83).rgb-.5;
  vec2 slopes=a.xy*.54+(b.xy*rot)*.44+c.xy*.42+(d.xy*rot)*.35;
  vec3 n=normalize(N+vec3(slopes.x,0.,slopes.y)*(.55+.038*wind));
  float nv=max(.015,dot(view,n));
  vec3 r=reflect(-view,n);
  float horizon=smoothstep(0.,.13,r.y);
  r.y=abs(r.y)*.88+.003;
  vec3 reflection=air(normalize(r),2.35+.9*smoothstep(15.,180.,dist));
  // Fresnel reflection, sky occlusion by adjacent waves and transmission through the crest.
  float fresnel=.021+.979*pow(1.-nv,5.);
  float rim=pow(max(0.,dot(-view,sun)),5.);
  float nl=dot(n,sun);
  float transmission=smoothstep(-.22,.5,P.y+.53*compression);
  vec3 deep=mix(vec3(.0014,.011,.021),vec3(.004,.073,.079),transmission);
  deep+=vec3(.001,.076,.054)*transmission*(.16+rim)*(.36+shade);
  deep*=.62+.38*shade+.38*max(0.,nl);
  vec3 col=mix(deep,reflection*(.32+.61*horizon)*(.7+.3*shade),fresnel);
  // Narrow solar glitter broadens into distant, unresolved glints.
  vec3 halfV=normalize(view+sun);
  float alpha2=.00042+.005*smoothstep(8.,98.,dist);
  float nh=clamp(dot(halfV,n),0.,1.);
  float denom=(1.-nh*nh)+alpha2;
  float glint=.024*alpha2/(denom*denom)*(.19+.81*shade)*smoothstep(-.014,.062,nl);
  col+=sunlight*glint*(.6+6.*pow(1.-max(dot(halfV,view),0.),4.));

  // Foam starts where the horizontal Gerstner displacement folds the surface.
  vec2 drift=p-t*.34+.34*a.rg+.12*b.rg;
  vec3 froth=texture(foam,drift*vec2(.22,.115)).rgb;
  vec3 fine=texture(foam,rot*drift*.76-.024*t).rgb;
  float lace=.6*froth.r+.4*fine.r;
  float breakage=compression+.35*a.b+.24*b.b+.12*c.b+.13*(froth.g-.5);
  float cap=smoothstep(.235,.49,breakage+.38*(lace-.46));
  float bubbles=smoothstep(.07,.32,breakage)*smoothstep(.46,.83,lace);
  float across=abs(dot(P.xz,vec2(-forward.y,forward.x)));
  float along=dot(P.xz,forward);
  float wake=1.-smoothstep(.25,1.35,abs(across-.55+.37*along)+max(0.,along-.5)*.83);
  wake*=smoothstep(.12,.74,froth.b+lace+impact*.25-.34);
  float white=clamp(cap*(.47+lace)+.45*bubbles+wake*.92,0.,1.);
  vec3 diffuse=vec3(.24,.307,.348)+sunlight*(.12+max(nl,0.)*.95)*shade;
  col=mix(col,diffuse*(.52+.91*fine.b),white);
  vec3 haze=mix(vec3(.22,.245,.273),vec3(.91,.47,.192),rim);
  col=mix(col,haze,1.-exp(-dist*.00166));
  gl_FragColor=vec4(col,1.);
}`;

export async function createSea(scene,renderer,sun){
  const loader=new THREE.TextureLoader();
  const [horizon,chop,foam]=await Promise.all(['cape.webp','chop.png','spindrift.png'].map(path=>loader.loadAsync('./'+path)));
  horizon.wrapS=THREE.RepeatWrapping;
  for(const tex of [chop,foam]){
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.anisotropy=4;
  }
  const phase=waves.map(w=>new THREE.Vector2(w.phase,w.chop));
  const uniforms={horizon:{value:horizon},sun:{value:sun},chop:{value:chop},foam:{value:foam},
    time:{value:0},offset:{value:new THREE.Vector2()},forward:{value:new THREE.Vector2(0,-1)},
    impact:{value:0},wind:{value:11},phase:{value:phase},
    wave:{value:waves.map(w=>new THREE.Vector4(w.kx,w.kz,w.amp,Math.hypot(w.kx,w.kz)))} };
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,60,38),new THREE.ShaderMaterial({
    uniforms,depthWrite:false,side:THREE.BackSide,
    vertexShader:`varying vec3 ray;
    void main(){ray=position; gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}`,
    fragmentShader:`${sky}
    varying vec3 ray;
    void main(){
      vec3 v=normalize(ray);
      vec3 col=air(v,.22);
      float a=length(v-sun);
      col+=sunlight*(32.*(1.-smoothstep(.011,.013,a))+.0028/(a*a+.00075));
      if(v.y<-.002)col=vec3(.054,.11,.135);
      gl_FragColor=vec4(col,1.);
    }`
  }));
  dome.frustumCulled=false;
  dome.renderOrder=-10;
  const water=new THREE.Mesh(fan(),new THREE.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide}));
  water.frustumCulled=false;
  scene.add(water,dome);
  // Integrate incident radiance, including the sunlit waves below, into a filtered HDR probe.
  const pmrem=new THREE.PMREMGenerator(renderer);
  const probe=pmrem.fromScene(scene,.015,.05,3000,{size:256,position:new THREE.Vector3(0,1.24,0)});
  scene.environment=probe.texture;
  scene.environmentIntensity=1.38;
  pmrem.dispose();
  return s=>{
    for(const [i,w] of waves.entries())phase[i].x=(w.phase+w.kx*s.x+w.kz*s.z-w.omega*s.t)%(2*Math.PI);
    uniforms.offset.value.set(s.x,s.z);
    uniforms.forward.value.set(Math.sin(s.heading),-Math.cos(s.heading));
    uniforms.time.value=s.t;
    uniforms.impact.value=s.impact;
    uniforms.wind.value=s.wind;
  };
}
