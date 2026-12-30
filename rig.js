import * as THREE from 'three';
import {createKite} from './kite.js';
import {createRider} from './rider.js';
import {localBounce} from './bounce.js';
const V=THREE.Vector3;
const {sin,cos}=Math;

function cord(scene,color,r0,r1){
  const material=new THREE.MeshStandardMaterial({color,roughness:.7});
  const line=new THREE.Mesh(new THREE.CylinderGeometry(r1,r0,1,7),material);
  scene.add(line);
  const up=new V(0,1,0),d=new V();
  return (a,b)=>{
    d.subVectors(b,a);
    line.position.lerpVectors(a,b,.5);
    line.scale.y=d.length();
    line.quaternion.setFromUnitVectors(up,d.normalize());
  };
}

export function attachRig(scene,camera,renderer,sun){
  const kite=createKite(),bar=createRider();
  scene.add(bar.group,kite.group);
  const bounce=localBounce(renderer,scene,bar.group,sun);
  const main=cord(scene,0x242728,.005,.0038);
  const trim=cord(scene,0x14191d,.012,.008);
  const rear=[0xe82a0d,0x1c2325].map(c=>cord(scene,c,.00175,.012));
  const front=[0,1].map(()=>cord(scene,0x292728,.0017,.014));
  const anchor=new V(),split=new V(),knob=new V(),tip=new V(),top=new V();
  return (s,view)=>{
    const {t,elevation,azimuth,heading,steer,power,roll,pitch}=s;
    const portrait=camera.aspect<1, width=Math.min(1,camera.aspect/1.27);
    const gaze=portrait?(azimuth-.33)*.78-.047:heading*.62+(azimuth-.33)*.22+.026*sin(t*.96);
    const nod=-.027+pitch*.095+.014*sin(t*1.4)+.005*sin(t*7.7)*s.impact+Math.max(0,elevation-.395)*.85;
    const lean=roll*.51-.026+.019*sin(t*1.35);
    camera.position.set(.038*sin(t*1.6)-.12*roll,s.body+1.29+.013*sin(t*4.1),.08);
    camera.rotation.set(nod,-gaze,lean,'YXZ');
    camera.fov=portrait?87:73;
    if(view==='wide') camera.fov=88;
    if(view==='ocean'){camera.rotation.x-=.30;camera.rotation.y+=.62;}
    if(view==='away'){camera.rotation.y-=.6;camera.rotation.x-=.11;}
    camera.updateProjectionMatrix();
    const leftRight=.085*(azimuth-.24)+.009*sin(t*2.26);
    const distance=.46-.066*(power-.56);
    const reach=Math.min(1.93,1/width);
    bar.group.position.set(leftRight,(-.205+.012*sin(t*1.8)-.017*power-(portrait?.036:0))*reach,-distance*reach);
    bar.group.position.applyAxisAngle(new V(0,1,0),-gaze).add(camera.position);
    bar.group.rotation.set(elevation-.78,-gaze-.12+steer*.09,-.10-.2*steer+.036*sin(1.9*t)+.33*roll,'YXZ');
    bar.update(t,steer,power);
    const yaw=portrait?azimuth-.279:azimuth;
    kite.group.position.set(sin(yaw)*cos(elevation),sin(elevation),-cos(yaw)*cos(elevation)).multiplyScalar(17.7);
    kite.group.position.y+=1.04+s.y;
    kite.group.lookAt(bar.group.position);
    kite.group.rotateZ(-.33-.33*steer-.44*s.yawRate+.054*sin(1.8*t));
    kite.update(t,steer,power);
    bar.group.updateMatrixWorld();kite.group.updateMatrixWorld();
    bounce();
    anchor.copy(bar.center).applyMatrix4(bar.group.matrixWorld);
    split.lerpVectors(anchor,kite.group.position,.098);
    knob.lerpVectors(anchor,split,.29);
    main(anchor,split);trim(knob,knob.clone().lerp(split,.11));
    for(let i=0;i<2;i++){
      rear[i](tip.copy(bar.tips[i]).applyMatrix4(bar.group.matrixWorld),top.copy(kite.tips[i]).applyMatrix4(kite.group.matrixWorld));
      front[i](split,top.copy(kite.bridles[i]).applyMatrix4(kite.group.matrixWorld));
    }
  };
}
