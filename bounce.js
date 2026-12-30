import * as THREE from 'three';

// Reflective shadow map for short-range indirect daylight on the rider. Capture
// flux from the sun's viewpoint and integrate the visible patches as area lights.
export function localBounce(renderer,scene,bar,sun){
  const size=1.08;
  const target=new THREE.WebGLRenderTarget(256,256,{type:THREE.HalfFloatType,
    generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
  const camera=new THREE.OrthographicCamera(-size/2,size/2,size/2,-size/2,.1,2.1);
  camera.layers.set(1);
  const flux=new THREE.ShaderMaterial({vertexColors:true,
    vertexShader:`varying vec3 energy;
      void main(){
        float lit=max(0.,(normalMatrix*normal).z);
        energy=color*vec3(1.23,.69,.27)*lit;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 energy; void main(){gl_FragColor=vec4(energy,gl_FragCoord.z);}`
  });
  const worldToLight=new THREE.Matrix4(),lightToWorld=new THREE.Matrix4();
  bar.traverse(node=>{
    if(!node.isMesh)return;
    node.layers.enable(1);
    node.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{flux:{value:target.texture},worldToLight:{value:worldToLight},lightToWorld:{value:lightToWorld}});
      shader.fragmentShader=`uniform sampler2D flux;
        uniform mat4 worldToLight,lightToWorld;\n`+shader.fragmentShader.replace('#include <lights_fragment_begin>',`
        #include <lights_fragment_begin>
        vec3 wp=(-vViewPosition-viewMatrix[3].xyz)*mat3(viewMatrix);
        vec3 wn=normalize(normal*mat3(viewMatrix));
        vec3 clip=(worldToLight*vec4(wp,1.)).xyz;
        for(int i=0;i<20;i++){
          float u=(float(i)+.5)*.05;
          float a=2.4*float(i);
          vec2 xy=clip.xy+u*.226*vec2(cos(a),sin(a));
          vec4 hit=textureLod(flux,xy*.5+.5,1.+u*1.7);
          vec3 d=(lightToWorld*vec4(xy,hit.a*2.-1.,1.)).xyz-wp;
          float r2=dot(d,d)+.00024;
          irradiance+=hit.rgb*(.0047*u*max(0.,dot(wn,d))/(r2*sqrt(r2)));
        }
      `);
    };
  });
  return ()=>{
    camera.position.copy(bar.position).addScaledVector(sun,1.1);
    camera.lookAt(bar.position);
    camera.updateMatrixWorld();
    worldToLight.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    lightToWorld.copy(worldToLight).invert();
    scene.overrideMaterial=flux;
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    scene.overrideMaterial=null;
  };
}
