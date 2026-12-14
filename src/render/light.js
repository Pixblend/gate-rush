// Paired depth slopes approximate short-range ambient occlusion in view space.
// Opposite samples cancel on flat or tilted ground. Depth discontinuities
// outside the near field do not darken unrelated objects in the background.
function contactPass(cam, radius, strength) {
  const pass=new ShaderPass({
    uniforms:{tDiffuse:{value:null},zMap:{value:null},pixel:{value:new THREE.Vector2()},
      lens:{value:new THREE.Vector4()},range:{value:radius},power:{value:strength}},
    vertexShader:TiltShiftShader.vertexShader,
    fragmentShader:`
    varying vec2 vUv;
    uniform sampler2D tDiffuse, zMap;
    uniform vec4 lens;
    uniform vec2 pixel;
    uniform float range, power;
    float depthAt(vec2 uv) {
      float d=texture2D(zMap,uv).r;
      if(lens.w>0.5) return mix(lens.x,lens.y,d);
      return lens.x*lens.y/(lens.y-d*(lens.y-lens.x));
    }
    float slope(vec2 delta,float d,float dist){
      float z=d-depthAt(vUv+delta*pixel);
      return z*inversesqrt(z*z+dist*dist)*(1.-smoothstep(.15,.83,abs(z)/min(range,dist*4.2)));
    }
    void main(){
      vec4 c=texture2D(tDiffuse,vUv);
      float d=depthAt(vUv);
      float scale=lens.z*(lens.w>.5?1.:d);
      float r=clamp(.24*range/scale,2.1,10.);
      float occ=0.;
      vec2 axis=vec2(.985,.172);
      for(int i=0;i<8;i++) {
        float stepSize=mix(1.6,r,(float(i)+.5)/8.);
        vec2 delta=floor(axis*stepSize+.5);
        float dist=length(delta)*scale;
        float a=slope(delta,d,dist)+slope(-delta,d,dist);
        occ+=max(a-.115,0.)*(1.16-.077*float(i));
        axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
      }
      float ao=clamp(occ*power/8.,0.,.68);
      c.rgb*=vec3(1.)-ao*vec3(1.,.959,.887);
      gl_FragColor=c;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const render=pass.render.bind(pass);
  pass.render=(renderer,out,input,...args)=>{
    const u=pass.uniforms;
    u.zMap.value=input.depthTexture;
    u.pixel.value.set(1/input.width,1/input.height);
    u.lens.value.set(cam.near,cam.far,2/(cam.projectionMatrix.elements[5]*input.height),cam.isOrthographicCamera?1:0);
    render(renderer,out,input,...args);
  };
  return pass;
}
function attachDepth(target) {
  target.depthTexture=new THREE.DepthTexture(target.width,target.height,THREE.UnsignedIntType);
}
