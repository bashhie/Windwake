import * as THREE from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {Ride} from './simulation.js';
import {createSea} from './sea.js';
import {attachRig} from './rig.js';
import {createSpray} from './spray.js';
import {installWorldTaste} from './world-taste-hook.js';

const canvas=document.querySelector('canvas');
const renderer=new THREE.WebGLRenderer({canvas,powerPreference:'high-performance'});
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(73,1,.025,3000);
const sun=new THREE.Vector3(-.497,.081,-.868).normalize();
const sea=await createSea(scene,renderer,sun);
const rig=attachRig(scene,camera,renderer,sun);
const spray=createSpray(scene);
const light=new THREE.DirectionalLight(0xffc582,3.86);
scene.add(light,light.target);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
light.castShadow=true;
light.shadow.mapSize.set(1024,1024);
Object.assign(light.shadow.camera,{near:.5,far:6,left:-.56,right:.56,top:.56,bottom:-.56});
Object.assign(light.shadow,{bias:-.00006,normalBias:.001,radius:3});

const hdr=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});
const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.145,.62,1.33);
const film=new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms:{frame:{value:hdr.texture}},depthWrite:false,depthTest:false,
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D frame; varying vec2 v;
  void main(){
    vec3 x=texture2D(frame,v).rgb*.95;
    vec3 col=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
    col+=vec3(.002,.004,.007)*(1.-col);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`
}));
function resize(){
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight;
  hdr.setSize(canvas.width,canvas.height);
  bloom.setSize(canvas.width/2,canvas.height/2);
}
resize();addEventListener('resize',resize);
let ride=new Ride(),view='hero',rate=1,prev=0,accumulator=0,paused=false;
const keys=new Set();
addEventListener('keydown',e=>{
  keys.add(e.code);
  if(e.code==='Space'&&!e.repeat)paused=!paused;
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
function axis(a,b){return +(keys.has(a)||keys.has(b));}
function draw(){
  sea(ride);rig(ride,view);
  if(ride.t===0)spray.sample(ride,true);
  spray.update(ride,canvas.height);
  light.target.position.set(0,camera.position.y-.24,-.32);
  light.position.copy(light.target.position).addScaledVector(sun,3);
  renderer.setRenderTarget(hdr);
  renderer.render(scene,camera);
  bloom.render(renderer,null,hdr);
  renderer.setRenderTarget(null);film.render(renderer);
}
function advance(seconds){
  accumulator+=seconds;
  const steer=axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft');
  const trim=axis('KeyW','ArrowUp')-axis('KeyS','ArrowDown');
  while(accumulator>=1/120){ride.step(1/120,steer,trim);spray.sample(ride);accumulator-=1/120;}
  draw();
}
installWorldTaste({cameras:{hero:{},wide:{},ocean:{},away:{},motion:{}},
  setView(_,name){view=name;ride=new Ride();accumulator=0;draw();},setTimeScale(s){rate=s;}});
window.__worldTaste.advance=advance;
draw();
renderer.setAnimationLoop(now=>{
  const dt=Math.max(0,Math.min((now-prev)*.001,.067));prev=now;
  if(!paused&&rate>0)advance(dt*rate);
});
