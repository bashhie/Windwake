import * as THREE from 'three';

// A fine mist, groups of individual sunlit beads and larger out-of-focus splashes.
// Ballistic trajectories are relative to the moving board. Each packet samples the
// speed and load at launch, so a landing propagates outwards through the plume.
export function createSpray(scene){
  const count=16400;
  const seed=new Float32Array(count*4);
  let state=56;
  const rand=()=>((state=Math.imul(state,16807)>>>0)/4294967296);
  for(let i=0;i<seed.length;i++) seed[i]=rand();
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
  geo.setAttribute('seed',new THREE.BufferAttribute(seed,4));
  const history=new THREE.DataTexture(new Float32Array(64*4),64,1,THREE.RGBAFormat,THREE.FloatType);
  const uniforms={clock:{value:0},history:{value:history},size:{value:0}};
  const mist=new THREE.Points(geo,new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`attribute vec4 seed;
    uniform float clock,size;
    uniform sampler2D history;
    varying vec4 tint;
    varying float soft;
    void main(){
      float turn=clock*2.36+seed.x;
      float age=fract(turn)/2.36;
      vec4 launch=texelFetch(history,ivec2(int(floor((clock-age)*120.+.5)) & 63,0),0);
      float side=seed.y<.5?-1.:1.;
      float intensity=clamp(launch.x+.14-.42*side*launch.w,.02,1.);
      float jitter=fract((seed.z+floor(turn))*.618034+seed.w*31.);
      float jet=sin((clock-age)*69.+side*5.)*.32+sin((clock-age)*117.)*.22;
      float v=(2.8+2.15*seed.z+jet)*(launch.y*.076+intensity*.58);
      float f=.63+.45*seed.w+.16*jet+age*(1.6-3.4*jitter);
      float x=side*(.43+age*(1.4+seed.w*1.2+jet*1.3)+.135*seed.z)+age*age*2.;
      float y=launch.z+.07+age*(v-4.905*age);
      vec4 mv=modelViewMatrix*vec4(x,y,-f,1.);
      gl_Position=projectionMatrix*mv;
      soft=step(.965,jitter);
      float radius=.0011+.0053*pow(fract(seed.y*2.),5.)+soft*.055;
      gl_PointSize=clamp(size*radius/(-mv.z),1.,size*.074);
      float sparkle=pow(fract(seed.w*64.+seed.z),7.);
      float alpha=(.26+sparkle*.54)*(.46+intensity)*smoothstep(.04,.15,age)*(1.-smoothstep(.22,.42,age));
      vec3 c=mix(vec3(1.6,1.05,.63),vec3(.64,.81,.95),step(0.,side));
      tint=vec4(c*(1.+2.*sparkle),alpha*mix(1.,.21,soft));
    }`,
    fragmentShader:`varying vec4 tint; varying float soft;
    void main(){
      vec2 d=gl_PointCoord*2.-1.;
      float r=dot(d,d);
      float a=mix(1.-smoothstep(.25,1.,r),exp(-r*4.),soft);
      gl_FragColor=vec4(tint.rgb,tint.a*a);
    }`
  }));
  mist.frustumCulled=false;
  scene.add(mist);
  return {
    sample(s,init=false){
      const i=Math.round(s.t*120)&63;
      const a=history.image.data;
      a[4*i]=init?.46:s.impact;a[4*i+1]=s.speed;a[4*i+2]=s.y;a[4*i+3]=s.steer;
      if(init)for(let j=1;j<64;j++)a.copyWithin(4*j,0,4);
    },
    update(s,height){
      uniforms.clock.value=s.t; uniforms.size.value=height;
      history.needsUpdate=true; mist.rotation.y=-s.heading;
    }
  };
}
