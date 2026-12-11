// Adapted from the supplied NAVIEN 3D sample; product geometry is unchanged.
window.SpecViewerLightRig=class {
  constructor(viewer,size,center){
    this.viewer=viewer;
    this.api=window.SpecViewerThree;this.scene=this.api.getScene(viewer);
    this.overviewRadius=viewer.getCameraOrbit().radius*2.1;
    const T=this.api,{x:w,y:h,z:d}=size,c=center,minY=c.y-h/2;
    this.gap=w*1.45;
    this.floorY=minY-this.gap;this.height=h+this.gap;this.center=c;
    this.root=new T.Object3D();this.root.name='Navien soft light';
    this.root.visible=false;this.scene.target.add(this.root);
    this.resources=[];this.shown=false;this.enabled=false;
    const lamps=[-1,1].map(sign=>({x:c.x+sign*w*.43,y:minY-h*.003,z:c.z}));
    const lightColor=new T.Vector3(1,.95,.84);
    for(const lamp of lamps){
      const spreadX=this.gap*.58,spreadZ=this.gap*.58;
      const sourceRadius=new T.Vector3(.05,0,.05);
      const geometry=this.makeCone(T,sourceRadius.x,sourceRadius.z);this.resources.push(geometry);
      const camera=new T.Vector3();
      const material=new T.ShaderMaterial({
        uniforms:{localCamera:{value:camera},lightColor:{value:lightColor},sourceRadius:{value:sourceRadius}},
        transparent:true,depthWrite:false,side:1,toneMapped:false,
        vertexShader:'varying vec3 localPoint; void main(){localPoint=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:`
          varying vec3 localPoint;
          uniform vec3 localCamera;
          uniform vec3 lightColor;
          uniform vec3 sourceRadius;
          void main(){
            vec3 ray=normalize(localPoint-localCamera);
            // Intersect a unit bounding box first, avoiding empty-space samples.
            vec3 inverseRay=1.0/(ray+vec3(0.000001));
            vec3 nearBox=(vec3(-1.0,-1.0,-1.0)-localCamera)*inverseRay;
            vec3 farBox=(vec3(1.0,0.0,1.0)-localCamera)*inverseRay;
            vec3 nearAxis=min(nearBox,farBox),farAxis=max(nearBox,farBox);
            float startDistance=max(0.0,max(nearAxis.x,max(nearAxis.y,nearAxis.z)));
            float endDistance=min(length(localPoint-localCamera),min(farAxis.x,min(farAxis.y,farAxis.z)));
            float stepSize=max(0.0,endDistance-startDistance)/16.0;
            float density=0.0;
            for(int i=0;i<16;i++){
              vec3 p=localCamera+ray*(startDistance+(float(i)+0.5)*stepSize);
              float height=-p.y;
              if(height>0.0&&height<1.0){
                vec2 radius=mix(sourceRadius.xz,vec2(1.0),height);
                float radial=length(p.xz/radius);
                float edge=1.0-smoothstep(0.05,1.0,radial);
                float fade=smoothstep(0.0,0.07,height)*(1.0-smoothstep(0.5,1.0,height));
                density+=edge*edge*fade*stepSize;
              }
            }
            float opacity=1.0-exp(-density*2.1);
            if(opacity<0.002)discard;
            gl_FragColor=vec4(lightColor,opacity);
          }`
      });
      const beam=new T.Mesh(geometry,material);
      beam.position.set(lamp.x,lamp.y,lamp.z);
      beam.scale.set(spreadX,this.gap,spreadZ);
      beam.userData.noHit=true;
      beam.onBeforeRender=(renderer,scene,cameraObject)=>{cameraObject.getWorldPosition(camera);beam.worldToLocal(camera);};
      this.root.add(beam);this.resources.push(material);
      const poolGeometry=new T.PlaneGeometry(this.gap*1.2,this.gap*1.2);
      const poolMaterial=new T.ShaderMaterial({
        uniforms:{lightColor:{value:lightColor}},
        transparent:true,depthWrite:false,side:2,toneMapped:false,
        vertexShader:'varying vec2 lightUV; void main(){lightUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:'uniform vec3 lightColor;varying vec2 lightUV; void main(){float r=length((lightUV-.5)*2.0);float alpha=exp(-r*r*5.0)*(1.0-smoothstep(.55,1.0,r))*.21;if(alpha<.002)discard;gl_FragColor=vec4(lightColor,alpha);}'
      });
      const pool=new T.Mesh(poolGeometry,poolMaterial);pool.rotation.x=-Math.PI/2;
      pool.position.set(lamp.x,lamp.y-this.gap,lamp.z);pool.userData.noHit=true;
      this.root.add(pool);this.resources.push(poolGeometry,poolMaterial);
    }
  }
  makeCone(T,topRadiusX=.05,topRadiusZ=topRadiusX){
    const geometry=new T.BufferGeometry(),vertices=[];
    const point=(angle,y,radiusX,radiusZ=radiusX)=>[Math.cos(angle)*radiusX,y,Math.sin(angle)*radiusZ];
    for(let i=0;i<32;i++){
      const a=i/32*Math.PI*2,b=(i+1)/32*Math.PI*2;
      const topA=point(a,0,topRadiusX,topRadiusZ),topB=point(b,0,topRadiusX,topRadiusZ),bottomA=point(a,-1,1),bottomB=point(b,-1,1);
      vertices.push(...topA,...topB,...bottomA,...topB,...bottomB,...bottomA);
      vertices.push(0,0,0,...topB,...topA,0,-1,0,...bottomA,...bottomB);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();return geometry;
  }
  setEnabled(on){
    this.enabled=on;this.shown=this.shown||on;this.root.visible=on;this.scene.queueRender();
  }
  zoomToLight(){
    const orbit=this.viewer.getCameraOrbit(),radius=Math.max(orbit.radius,this.overviewRadius);
    // This explicit action only zooms out. Never move the orbit center or change angles.
    // Keep the shared zoom-out limit when opening the lighting overview.
    this.viewer.cameraOrbit=`${orbit.theta*180/Math.PI}deg ${orbit.phi*180/Math.PI}deg ${radius}m`;
  }
  showContext(visible){this.root.visible=this.enabled&&visible;this.scene.queueRender();}
  dispose(){
    this.disposed=true;this.root.removeFromParent();
    for(const resource of this.resources)resource.dispose?.();
    this.scene.queueRender();
  }
};

function drawRgiPanel(on){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d'),aspect=7.139/3.52;
  ctx.fillStyle='#000';ctx.fillRect(0,0,2048,2048);
  ctx.translate(1028,164);ctx.scale(1,-1/aspect);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 24px "Pretendard","Malgun Gothic",sans-serif';
  [['자동',-385],['조명',-268],['정지',-150],['풍량',150],['타이머',270],['필터',392]].forEach(([text,x])=>{ctx.fillStyle=on&&text==='조명'?'#eef3f8':'#2f3337';ctx.fillText(text,x,0);});
  if(!on)return canvas.toDataURL('image/png');
  ctx.strokeStyle='rgba(205,232,255,.3)';ctx.lineWidth=11;ctx.beginPath();ctx.arc(0,0,68,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='#f4f8ff';ctx.lineWidth=3.5;ctx.beginPath();ctx.arc(0,0,68,0,Math.PI*2);ctx.stroke();
  // Segment-display style "On": a full 0 and a lower-case n.
  ctx.strokeStyle='#f4f8ff';ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();ctx.roundRect(-31,-25,25,50,4);ctx.stroke();
  ctx.beginPath();ctx.moveTo(7,25);ctx.lineTo(7,2);ctx.lineTo(31,2);ctx.lineTo(31,25);ctx.stroke();
  return canvas.toDataURL('image/png');
}
window.createSpecPowerPreview = async function (model, size, center) {
  const bottom = model.model.materials[6], panel = model.model.materials[0];
  const source = bottom?.pbrMetallicRoughness.baseColorTexture?.texture?.source;
  if (!source || !panel) throw new Error('The island hood lighting textures are unavailable.');
  const thumbnail = await source.createThumbnail(1024, 1024);
  let image;
  try {
    image = await new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = thumbnail; });
  } finally { URL.revokeObjectURL(thumbnail); }
  const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = 1024; return c; };
  const off = canvas(), on = canvas(), mask = canvas();
  off.getContext('2d').drawImage(image, 0, 0); on.getContext('2d').drawImage(image, 0, 0);
  mask.getContext('2d').fillRect(0, 0, 1024, 1024);
  for (const [x, y, w, h] of [[56, 130, 33, 758], [935, 128, 33, 756]]) {
    for (const [c, color] of [[off, '#92928c'], [on, '#fff5dd'], [mask, '#fff']]) {
      const context = c.getContext('2d'); context.fillStyle = color;
      context.beginPath(); context.roundRect(x, y, w, h, 5); context.fill();
    }
  }
  const [offTexture, onTexture, emission, panelOff, panelOn] = await Promise.all([
    off.toDataURL('image/png'), on.toDataURL('image/png'), mask.toDataURL('image/png'), drawRgiPanel(false), drawRgiPanel(true)
  ].map(url => model.createTexture(url)));
  bottom.emissiveTexture.setTexture(emission);
  panel.setEmissiveFactor([1, 1, 1]); panel.setEmissiveStrength?.(1.6);
  const light = new window.SpecViewerLightRig(model, size, center);
  return {
    setEnabled(enabled) {
      bottom.pbrMetallicRoughness.baseColorTexture.setTexture(enabled ? onTexture : offTexture);
      bottom.setEmissiveFactor(enabled ? [1, .83, .56] : [0, 0, 0]);
      bottom.setEmissiveStrength(enabled ? 2.5 : 0);
      panel.emissiveTexture.setTexture(enabled ? panelOn : panelOff);
      light.setEnabled(enabled);
    },
    showContext(visible) { light.showContext(visible); },
    zoomToLight() { light.zoomToLight(); }
  };
};
