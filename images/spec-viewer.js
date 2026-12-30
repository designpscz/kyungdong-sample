(function () {
  'use strict';
  // Mark exterior parts visible in the model; omit concealed internal components.
  const features = [
    ['인덕션 자동 연동', '연동이 지원되는 나비엔 매직 인덕션과 연결하면 후드와 조명이 켜지고, 화력에 맞춰 풍량을 조절합니다. 조리 후 남은 냄새와 연기도 관리합니다.', [0, -.4, .5], [0, 0, 1], '0deg 90deg auto'],
    ['하단 필터망', '조리 중 발생하는 기름 입자를 걸러주는 하단 필터망입니다. 제품을 아래쪽으로 돌려 형태와 위치를 확인해 보세요.', [0, -.5, -.12], [0, -1, 0], '0deg 160deg auto'],
    ['모던한 아일랜드 디자인', '아일랜드 주방에 어울리는 스테인리스 스틸 디자인. 조리 공간 바로 위에서 연기와 냄새를 흡입합니다.', [.5, .18, .13], [1, 0, 0], '90deg 90deg auto'],
    ['밝은 LED 조명', '밝은 LED 램프로 조리 공간을 밝혀 요리하는 동안 시야를 확보해 줍니다. 전원 버튼으로 조명이 켜진 모습을 확인해 보세요.', [.43, -.5, 0], [0, -1, 0], '0deg 160deg auto'],
    ['터치 조작 · 필터 세척 알림', '자동모드와 자주 쓰는 기능을 터치로 조작하고, 필터 세척 알림으로 관리 시점을 확인할 수 있습니다.', [.19, -.4, .5], [0, 0, 1], '0deg 90deg auto'],
    ['나비엔 스마트 앱', '스마트 앱에서 전원·풍량·조명을 제어하고 인덕션 연동을 설정할 수 있습니다. 연결 가능한 인덕션 모델도 앱에서 확인할 수 있습니다.', [-.19, -.4, .5], [0, 0, 1], '0deg 90deg auto']
  ];
  // Frame the actual part, independently of the raised number markers.
  const featureViews = [
    {target: [0, -.444, .5], fov: 12, controlPanel: true},
    {target: [0, -.5, 0], width: 1.05, height: .55},
    {target: [0, .05, 0], width: 1.1, height: .72},
    {target: [.38, -.5, 0], width: .48, height: .42},
    {target: [0, -.444, .5], fov: 12, controlPanel: true},
    {target: [0, -.444, .5], fov: 12, controlPanel: true}
  ];
  const axis = ['x', 'y', 'z'];
  const clamp = (value, min, max) => Math.max(min, Math.min(Math.max(min, max), value));
  document.querySelectorAll('.spec-3d').forEach(function (viewer) {
    const model = viewer.querySelector('model-viewer');
    if (!model) return;
    const stage = viewer.querySelector('.spec-3d-stage');
    const status = viewer.querySelector('.spec-3d-status');
    const angles = [...viewer.querySelectorAll('[data-orbit]')];
    const dimensionsButton = viewer.querySelector('[data-viewer-dimensions]');
    const pointsButton = viewer.querySelector('[data-viewer-points]');
    const powerButton = viewer.querySelector('[data-viewer-power]');
    const fullscreenButton = viewer.querySelector('[data-viewer-fullscreen]');
    const helpButton = viewer.querySelector('[data-viewer-help]');
    const help = viewer.querySelector('.spec-3d-help');
    const caption = viewer.querySelector('.spec-3d-caption');
    const svg = viewer.querySelector('.spec-3d-dimensions');
    const initialOrbit = model.getAttribute('camera-orbit');
    const initialFov = model.getAttribute('field-of-view');
    let loaded = false, dimensions = false, points = true, power = false;
    let selectedPoint = -1, size, center, guides, overlayFrame, lighting;
    let detailFocus = null, home = null, placed = [0,0,0], pointer = null, aim = null;
    let fallbackDialog, placeholder, savedOverflow;
    const hotspots = [];
    // Inline, the wheel zooms only while the pointer is on the product itself; anywhere else
    // it scrolls the page. The choice holds until the wheel rests, so a scroll that passes
    // over the product, or a product that shrinks away from the pointer, does not switch it.
    let wheelZooms = false, wheelTime = -Infinity;
    window.addEventListener('wheel',event => {
      const resting = event.timeStamp-wheelTime > 300; wheelTime = event.timeStamp;
      if (resting) wheelZooms = loaded && event.composedPath().includes(stage) && !!model.positionAndNormalFromPoint(event.clientX,event.clientY);
      if (home && !detailFocus && event.deltaY && !wheelScrolls()) aimAt(event.deltaY < 0 ? event : null);
    },{capture:true,passive:true});
    const wheelScrolls = () => !wheelZooms && !stage.classList.contains('is-expanded');
    // Keep model-viewer's own wheel zoom out of it while the page scrolls.
    stage.addEventListener('wheel',event => { if (wheelScrolls()) event.stopPropagation(); },{capture:true,passive:true});
    // Floating controls sit above the canvas, so pass their wheel input on.
    stage.addEventListener('wheel',event => {
      if (event.defaultPrevented || wheelScrolls()) return;
      event.preventDefault();
      if (loaded && event.deltaY) {
        const delta = event.deltaY * (event.deltaMode === 1 ? 18 : 1);
        model.zoom(-delta / 30);
      }
    },{passive:false});
    function selectAngle(button) {
      angles.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    }
    const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    // The camera as it is now: its axes, and its zoom as a share of the default view (below 1 is closer).
    function lens() {
      const {theta, phi, radius} = model.getCameraOrbit(), aspect = model.clientWidth/model.clientHeight;
      const half = fov => Math.tan(parseFloat(fov)*Math.PI/360), wide = Math.max(1,model.getIdealAspect()/aspect);
      const tan = half(model.getFieldOfView())*wide, homeTan = half(initialFov)*wide;
      return {theta, phi, radius, aspect, tan, homeTan, zoom: radius*tan/(home.radius*homeTan),
        back: [Math.sin(phi)*Math.sin(theta),Math.cos(phi),Math.sin(phi)*Math.cos(theta)],
        up: [-Math.cos(phi)*Math.sin(theta),Math.sin(phi),-Math.cos(phi)*Math.cos(theta)],
        right: [Math.cos(theta),0,-Math.sin(theta)]};
    }
    // Wheel zoom towards the pointer: note the spot on the product under it, then keep that
    // spot in place while the view comes closer. Zooming out leads back to the default view.
    function aimAt(event) {
      if (!event) { pointer = null; return; }
      const {theta, phi, radius, tan, aspect, zoom} = lens(), box = model.getBoundingClientRect();
      const x = ((event.clientX-box.left)/box.width*2-1)*aspect, y = 1-(event.clientY-box.top)/box.height*2;
      if (pointer?.x === x && pointer.y === y && pointer.theta === theta && pointer.phi === phi) return;
      pointer = {x, y, theta, phi, spot: zoom < 1 ? spotAt(x,y,placed,radius,tan) : null};
    }
    // Positions here are relative to the centre of the product, whose shape is close to its box.
    function spotAt(x, y, target, radius, tan) {
      const {back, up, right} = lens(), half = axis.map(key => size[key]/2);
      const from = back.map((value,i) => target[i]+value*radius), ray = back.map((value,i) => (right[i]*x+up[i]*y)*tan-value);
      const sides = ray.map((value,i) => [(-half[i]-from[i])/value,(half[i]-from[i])/value].sort((a,b) => a-b));
      const near = Math.max(...sides.map(side => side[0])), far = Math.min(...sides.map(side => side[1]));
      const point = from.map((value,i) => clamp(value+ray[i]*(near <= far ? near : radius),-half[i],half[i]));
      const offset = point.map((value,i) => value-target[i]), depth = dot(offset,back), scale = (radius-depth)*tan;
      return {point, depth, x: dot(offset,right)/scale, y: dot(offset,up)/scale};
    }
    function holdSpot() {
      if (!pointer) return;
      const {theta, phi, radius, tan, homeTan, zoom, back, up, right} = lens();
      if (Math.abs(theta-pointer.theta)+Math.abs(phi-pointer.phi) > .001) { pointer = null; return; }
      if (zoom >= 1) { pointer.spot = null; return; }
      const lift = homeLift();
      const spot = pointer.spot ||= spotAt(pointer.x,pointer.y,[0,lift/zoom,0],home.radius,homeTan);
      const scale = (radius-spot.depth)*tan;
      const target = spot.point.map((value,i) => value-(right[i]*spot.x+up[i]*spot.y)*scale-back[i]*spot.depth);
      aim = {zoom, offset: [target[0],target[1]-lift,target[2]]};
    }
    // Inline, aim the camera so the product's lowest corner rests on the bottom edge of the
    // stage, however it is turned. Zooming scales it in place. With the power or the dimensions on it rises a little, which leaves room for
    // the light beams and the labels inside the stage. Fullscreen centres it.
    function homeLift() {
      if (!home || stage.classList.contains('is-expanded')) return 0;
      const height = model.clientHeight, aspect = model.clientWidth / height;
      const wanted = height/2 - (power || dimensions ? Math.min(72,height*.12) : 0);
      if (!height || !Number.isFinite(wanted)) return 0;
      const {phi, back, up, zoom, homeTan: tan} = lens(), {radius} = home;
      // Seen almost straight from above or below, it returns to the centre.
      const share = clamp((Math.sin(phi)-.4)/.25,0,1);
      const lowest = lift => Math.max(...[-.5,.5].flatMap(x => [-.5,.5].flatMap(y => [-.5,.5].map(z => {
        const v = [x*size.x,y*size.y-lift,z*size.z];
        return -dot(v,up) / ((radius-dot(v,back))*tan) * height/2;
      }))));
      let low = -size.y/2, high = size.y/2;
      for (let i = 0; i < 30; i++) { const middle = (low+high)/2; if (lowest(middle) < wanted) low = middle; else high = middle; }
      return (low+high)/2*share*zoom;
    }
    function homeTarget() {
      if (!home) return 'auto auto auto';
      const {zoom} = lens();
      if (zoom >= 1) aim = null;
      const share = aim ? (1-zoom)/(1-aim.zoom) : 0;
      placed = [0,homeLift(),0].map((value,i) => value + (aim ? aim.offset[i]*share : 0));
      return axis.map((key,i) => (center[key]+placed[i]) + 'm').join(' ');
    }
    // Any move other than zooming lets go of the spot under the pointer.
    function settle() { pointer = null; if (home && !detailFocus) model.cameraTarget = homeTarget(); }
    // model-viewer eases its target separately from the zoom, which would make the product
    // bob. Move the target by the same step in the same frame instead.
    function follow() {
      if (!home || detailFocus) return;
      const before = placed; holdSpot(); model.cameraTarget = homeTarget();
      const step = placed.map((value,i) => value-before[i]), scene = window.SpecViewerThree?.getScene(model);
      if (!step.some(Boolean) || !scene?.target) return;
      axis.forEach((key,i) => { scene.target.position[key] -= step[i]; }); scene.target.updateMatrixWorld(); scene.queueRender();
    }
    // A product left zoomed out would widen the space around it, so return to the default
    // size (keeping the rotation) once the visitor moves on.
    function restoreSize() {
      if (!home || detailFocus || stage.classList.contains('is-expanded')) return;
      const orbit = model.getCameraOrbit();
      if (orbit.radius <= home.radius*1.001) return;
      model.cameraOrbit = orbit.theta + 'rad ' + orbit.phi + 'rad ' + home.radius + 'm';
      model.fieldOfView = initialFov; model.cameraTarget = homeTarget();
    }
    stage.addEventListener('pointerleave',event => { if (event.pointerType === 'mouse') restoreSize(); });
    window.addEventListener('scroll',restoreSize,{passive:true});
    function setOrbit(orbit, button) {
      detailFocus = pointer = aim = null;
      model.cameraOrbit = orbit; model.cameraTarget = homeTarget();
      model.fieldOfView = initialFov;
      selectAngle(button); lighting?.showContext(!orbit.includes('160deg'));
    }
    function focusFeature(feature, index) {
      const view = featureViews[index], aspect = model.clientWidth / model.clientHeight;
      const fovDegrees = view.fov || parseFloat(initialFov), fov = fovDegrees * Math.PI / 180;
      // Match the reference display size, including the viewer's portrait FOV adjustment.
      const span = view.controlPanel ? size.x*.505/(aspect*.66) : Math.max(size.x*view.width/aspect,size.y*view.height)/.76;
      const tanHalfFov = Math.tan(fov/2) * (view.controlPanel ? Math.max(1,model.getIdealAspect()/aspect) : 1);
      const radius = span / (2*tanHalfFov);
      // Leave more room above the display for its point captions.
      const [theta, phi] = feature[4].split(' ').slice(0,2).map(value => parseFloat(value) * Math.PI / 180);
      const up = [-Math.cos(phi)*Math.sin(theta), Math.sin(phi), -Math.cos(phi)*Math.cos(theta)];
      const lowerPixels = aspect < .8 ? Math.min(190,model.clientHeight*.31) : Math.min(125,model.clientHeight*.21);
      const offset = view.controlPanel ? span * lowerPixels / model.clientHeight : 0;
      const target = view.target.map((fraction, i) => center[axis[i]] + fraction * size[axis[i]] + up[i]*offset);
      pointer = aim = null;
      detailFocus = {target, lastSpan: null, startSpan: null, returnSpan: Math.max(size.y, size.x / aspect) / 1.4};
      model.cameraTarget = target.map(value => value + 'm').join(' ');
      model.cameraOrbit = feature[4].replace('auto', radius + 'm');
      model.fieldOfView = fovDegrees + 'deg';
      selectAngle(angles.find(item => item.dataset.orbit === feature[4]));
      lighting?.showContext(!feature[4].includes('160deg'));
    }
    function recenterOnZoomOut(source) {
      if (!detailFocus) return;
      const focus = detailFocus;
      // Use visible span so wheel and pinch zoom work with any field of view.
      const span = model.getCameraOrbit().radius * Math.tan(model.getFieldOfView() * Math.PI / 360);
      const previous = focus.lastSpan; focus.lastSpan = span;
      if (previous === null) return;
      if (focus.startSpan === null) {
        if (source !== 'user-interaction' || span <= previous + .00001) return;
        focus.startSpan = previous;
        focus.returnSpan = Math.max(focus.returnSpan, previous * 1.6);
      }
      if (Math.abs(span-previous) < .00001) return;
      const progress = clamp((span-focus.startSpan)/(focus.returnSpan-focus.startSpan),0,1);
      if (progress === 1) { detailFocus = null; model.cameraTarget = homeTarget(); return; }
      const blend = progress * progress * (3-2*progress), lift = homeLift();
      model.cameraTarget = axis.map((key,i) => (focus.target[i] + (center[key]+(key === 'y' ? lift : 0)-focus.target[i])*blend) + 'm').join(' ');
    }
    function closeCaption() {
      selectedPoint = -1; caption.hidden = true;
      hotspots.forEach(button => { button.setAttribute('aria-expanded', 'false'); button.removeAttribute('aria-describedby'); });
    }
    function closeHelp() { help.hidden = true; helpButton.setAttribute('aria-expanded', 'false'); }
    function syncOverlays() {
      dimensionsButton.setAttribute('aria-pressed', String(dimensions));
      pointsButton.setAttribute('aria-pressed', String(points && !dimensions));
      hotspots.forEach(button => { button.hidden = !points || dimensions; });
      if (dimensions || !points) closeCaption();
      settle();
      // Overlay toggles must preserve the current orbit, zoom and field of view.
      refresh();
    }
    function makeHotspots() {
      features.forEach((feature, index) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'spec-3d-hotspot';
        button.textContent = index + 1; button.slot = 'hotspot-feature-' + index;
        button.dataset.position = feature[2].map((fraction, i) => center[axis[i]] + fraction * size[axis[i]]).join(' ');
        button.dataset.normal = feature[3].join(' '); button.dataset.visibilityAttribute = 'visible';
        button.setAttribute('aria-label', (index + 1) + '. ' + feature[0]);
        button.setAttribute('aria-controls', caption.id); button.setAttribute('aria-expanded', 'false');
        button.addEventListener('click', () => {
          if (selectedPoint === index) { closeCaption(); return; }
          closeHelp(); closeCaption(); selectedPoint = index;
          button.setAttribute('aria-expanded', 'true'); button.setAttribute('aria-describedby', caption.id);
          caption.querySelector('strong').textContent = (index + 1) + '. ' + feature[0];
          caption.querySelector('p').textContent = feature[1]; caption.hidden = false;
          focusFeature(feature, index); refresh();
        });
        model.append(button); hotspots.push(button);
      });
    }
    function buildGuides() {
      const {x: w, y: h, z: d} = size, c = center;
      const min = {x: c.x-w/2, y: c.y-h/2, z: c.z-d/2}, max = {x: c.x+w/2, y: c.y+h/2, z: c.z+d/2};
      const k = w/.36, o = .07*k, t = .03*k, y = min.y, z = max.z+o, xs = max.x+o, xh = min.x-o;
      const positions = [], at = p => positions.push(p)-1, segment = (a, b) => [at(a), at(b)];
      const lines = [
        {name: '가로', value: 360, line: segment([min.x,y,z],[max.x,y,z]), ticks: [segment([min.x,y,z-t],[min.x,y,z+t]),segment([max.x,y,z-t],[max.x,y,z+t])], label: at([c.x,y,z+.07*k])},
        {name: '깊이', value: 360, line: segment([xs,y,min.z],[xs,y,max.z]), ticks: [segment([xs-t,y,min.z],[xs+t,y,min.z]),segment([xs-t,y,max.z],[xs+t,y,max.z])], label: at([xs+.08*k,y,c.z])},
        {name: '높이', value: 750, line: segment([xh,min.y,max.z],[xh,max.y,max.z]), ticks: [segment([xh-t,min.y,max.z],[xh+t,min.y,max.z]),segment([xh-t,max.y,max.z],[xh+t,max.y,max.z])], label: at([xh-.02*k,c.y,max.z])}
      ];
      positions.forEach((position, index) => {
        const anchor = document.createElement('span'); anchor.slot = 'hotspot-dimension-'+index;
        anchor.className = 'spec-3d-dim-anchor'; anchor.dataset.position = position.join(' '); anchor.dataset.normal = '0 0 1'; model.append(anchor);
      });
      // Project the display's full bounds so captions can avoid covering it.
      [[-.29,-.5],[.29,-.5],[-.29,-.405],[.29,-.405]].forEach(([x,y],index) => {
        const anchor = document.createElement('span'); anchor.slot = 'hotspot-panel-'+index;
        anchor.className = 'spec-3d-dim-anchor'; anchor.dataset.position = [c.x+w*x,c.y+h*y,max.z].join(' '); anchor.dataset.normal = '0 0 1'; model.append(anchor);
      });
      return {positions, lines, min, max, k};
    }
    function dimensionCamera() {
      const {theta, phi, radius} = model.getCameraOrbit(), target = model.getCameraTarget();
      const direction = [Math.sin(phi)*Math.sin(theta), Math.cos(phi), Math.sin(phi)*Math.cos(theta)];
      return {pos: axis.map((key, i) => target[key]+direction[i]*radius), dir: direction.map(v => -v)};
    }
    function occluded(camera, position) {
      const {min, max, k} = guides, e = .002*k;
      let near = 0, far = .999;
      for (let i = 0; i < 3; i++) {
        const low = min[axis[i]]+e, high = max[axis[i]]-e, delta = position[i]-camera.pos[i];
        if (Math.abs(delta) < 1e-9) { if (camera.pos[i] < low || camera.pos[i] > high) return false; continue; }
        let a = (low-camera.pos[i])/delta, b = (high-camera.pos[i])/delta;
        if (a > b) [a,b] = [b,a];
        near = Math.max(near,a); far = Math.min(far,b); if (near > far) return false;
      }
      return true;
    }
    function drawDimensions() {
      if (!dimensions || !loaded) { svg.replaceChildren(); return; }
      const projected = guides.positions.map((_,i) => model.queryHotspot('hotspot-dimension-'+i)?.canvasPosition);
      if (projected.some(p => !p)) return;
      const NS = 'http://www.w3.org/2000/svg';
      const make = (tag, attributes, parent) => {
        const element = document.createElementNS(NS,tag);
        for (const key in attributes) element.setAttribute(key,attributes[key]);
        parent.append(element); return element;
      };
      const lines = document.createElementNS(NS,'g'), labels = document.createElementNS(NS,'g'); svg.replaceChildren(lines,labels);
      const camera = dimensionCamera(), depth = p => p.reduce((sum,v,i) => sum+(v-camera.pos[i])*camera.dir[i],0);
      const draw = ([ia,ib]) => {
        const A = guides.positions[ia], B = guides.positions[ib], a = projected[ia], b = projected[ib], da = depth(A), db = depth(B);
        const screen = f => { const d = (1-f)*da+f*db; return {x: ((1-f)*da*a.x+f*db*b.x)/d, y: ((1-f)*da*a.y+f*db*b.y)/d}; };
        let start = null, shown = false;
        for (let i = 0; i <= 33; i++) {
          const f = i/32, visible = i <= 32 && !occluded(camera,A.map((v,j) => v+(B[j]-v)*f));
          if (visible && start === null) start = f;
          if (!visible && start !== null) {
            const p = screen(start), q = screen(Math.min(1,f-(i > 32 ? 1/32 : .5/32)));
            make('line',{x1:p.x,y1:p.y,x2:q.x,y2:q.y},lines); start = null; shown = true;
          }
        }
        return shown;
      };
      guides.lines.forEach(guide => {
        const shown = draw(guide.line); guide.ticks.forEach(draw);
        if (!shown || occluded(camera,guides.positions[guide.label])) return;
        const group = make('g',{},labels), rect = make('rect',{rx:13,height:26},group);
        // Use one alphabetic baseline for Korean and Latin text (including iOS WebKit).
        const text = make('text',{'text-anchor':'middle'},group);
        text.append(guide.name+' '); make('tspan',{class:'dim-value'},text).textContent = guide.value+' mm';
        const bounds = text.getBBox(), width = text.getComputedTextLength()+20, point = projected[guide.label];
        const x = clamp(point.x,width/2+4,svg.clientWidth-width/2-4), y = clamp(point.y,17,svg.clientHeight-17);
        rect.setAttribute('x',x-width/2); rect.setAttribute('y',y-13); rect.setAttribute('width',width);
        text.setAttribute('x',x); text.setAttribute('y',y-bounds.y-bounds.height/2);
      });
    }
    function positionCaption() {
      if (selectedPoint < 0 || caption.hidden) return;
      const projected = model.queryHotspot('hotspot-feature-'+selectedPoint)?.canvasPosition;
      const width = model.clientWidth, height = model.clientHeight;
      if (!projected || projected.x < 0 || projected.x > width || projected.y < 0 || projected.y > height) { caption.style.visibility = 'hidden'; return; }
      const maxWidth = Math.min(280,width-24); caption.style.width = maxWidth+'px';
      const boxHeight = caption.offsetHeight, gap = 20; let x = projected.x+gap, y = projected.y-26;
      if (x+maxWidth > width-12) x = projected.x-maxWidth-gap;
      if (x < 12) { x = projected.x-maxWidth/2; y = projected.y+gap; if (y+boxHeight > height-12) y = projected.y-boxHeight-gap; }
      x = clamp(x,12,width-maxWidth-12); y = clamp(y,12,height-boxHeight-12);
      if (featureViews[selectedPoint].controlPanel) {
        const corners = [0,1,2,3].map(i => model.queryHotspot('hotspot-panel-'+i)?.canvasPosition);
        if (corners.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))) {
          const panel = {left: Math.min(...corners.map(p=>p.x))-8, right: Math.max(...corners.map(p=>p.x))+8, top: Math.min(...corners.map(p=>p.y))-8, bottom: Math.max(...corners.map(p=>p.y))+8};
          const overlap = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          const box = (left,top) => ({left,right:left+maxWidth,top,bottom:top+boxHeight});
          if (overlap(box(x,y),panel)) {
            const r = model.getBoundingClientRect(), controls = stage.querySelector('.spec-3d-corner').getBoundingClientRect();
            const corner = {left:controls.left-r.left-8,right:controls.right-r.left+8,top:controls.top-r.top-8,bottom:controls.bottom-r.top+8};
            const above = Math.min(panel.top-14,projected.y-20)-boxHeight;
            const leftOfControls = clamp(corner.left-maxWidth-8,12,width-maxWidth-12);
            const candidates = [[x,above],[leftOfControls,above],[x,panel.bottom+14],[panel.left-maxWidth-14,y],[panel.right+14,y]];
            const clear = candidates.find(([left,top]) => left>=12 && left+maxWidth<=width-12 && top>=12 && top+boxHeight<=height-12 && !overlap(box(left,top),panel) && !overlap(box(left,top),corner));
            if (clear) [x,y] = clear;
          }
        }
      }
      const modelBox = model.getBoundingClientRect(), stageBox = stage.getBoundingClientRect(), offsetTop = modelBox.top-stageBox.top, offsetLeft = modelBox.left-stageBox.left;
      caption.style.left = (clamp(x,12,width-maxWidth-12)+offsetLeft)+'px'; caption.style.top = (clamp(y,12,height-boxHeight-12)+offsetTop)+'px'; caption.style.visibility = 'visible';
    }
    function refresh() {
      cancelAnimationFrame(overlayFrame); overlayFrame = requestAnimationFrame(() => { drawDimensions(); positionCaption(); });
    }
    async function setReady() {
      if (loaded) return;
      loaded = true; size = model.getDimensions(); center = model.getBoundingBoxCenter();
      const {theta, phi, radius} = model.getCameraOrbit(); home = {theta, phi, radius};
      model.cameraTarget = homeTarget(); model.jumpCameraToGoal();
      viewer.classList.add('is-ready'); fallbackDialog?.classList.add('is-ready'); status.textContent = ''; status.hidden = true;
      viewer.querySelectorAll('[data-orbit], [data-viewer-reset], [data-viewer-points], [data-viewer-dimensions]').forEach(button => { button.disabled = false; });
      makeHotspots(); guides = buildGuides(); refresh();
      try { lighting = await window.createSpecPowerPreview(model,size,center); lighting.setEnabled(false); powerButton.disabled = false; }
      catch (error) { status.textContent = '조명 미리보기를 준비하지 못했습니다.'; status.hidden = false; console.warn('3D lighting preview:',error.message); }
    }
    model.addEventListener('load',setReady); if (model.loaded) setReady();
    model.addEventListener('error',() => {
      loaded = false; detailFocus = null; viewer.classList.remove('is-ready'); closeCaption(); status.textContent = '3D 제품을 불러오지 못했습니다. 페이지를 새로고침해 주세요.'; status.hidden = false;
      viewer.querySelectorAll('[data-orbit], [data-viewer-reset], [data-viewer-points], [data-viewer-dimensions], [data-viewer-power]').forEach(button => { button.disabled = true; });
    });
    model.addEventListener('camera-change',event => {
      if (event.detail.source === 'user-interaction') selectAngle(null);
      recenterOnZoomOut(event.detail.source); follow();
      lighting?.showContext(model.getCameraOrbit().phi < Math.PI*.82); refresh();
    });
    model.addEventListener('click',event => { if (!event.composedPath().some(element => element.classList?.contains('spec-3d-hotspot'))) closeCaption(); });
    angles.forEach(button => button.addEventListener('click',() => { closeCaption(); setOrbit(button.dataset.orbit,button); }));
    dimensionsButton.addEventListener('click',() => { dimensions = !dimensions; closeHelp(); syncOverlays(); });
    pointsButton.addEventListener('click',() => { if (dimensions) { dimensions = false; points = true; } else points = !points; syncOverlays(); });
    viewer.querySelector('[data-viewer-reset]').addEventListener('click',() => {
      dimensions = false; points = true; closeHelp(); closeCaption(); model.resetTurntableRotation(); setOrbit(initialOrbit,null); syncOverlays();
    });
    powerButton.addEventListener('click',() => {
      if (!lighting) return;
      power = !power; lighting.setEnabled(power); stage.classList.toggle('has-power',power); viewer.classList.toggle('has-power',power); settle(); powerButton.setAttribute('aria-pressed',String(power));
      powerButton.querySelector('span').textContent = power ? '전원 끄기' : '전원 켜기'; powerButton.querySelector('b').textContent = power ? 'ON' : 'OFF';
      closeCaption();
    });
    caption.querySelector('button').addEventListener('click',() => { const previous = selectedPoint; closeCaption(); hotspots[previous]?.focus(); });
    helpButton.addEventListener('click',() => { closeCaption(); help.hidden = !help.hidden; helpButton.setAttribute('aria-expanded',String(!help.hidden)); });
    document.addEventListener('click',event => { if (!help.contains(event.target) && !helpButton.contains(event.target)) closeHelp(); });
    stage.addEventListener('keydown',event => {
      if (event.key !== 'Escape') return;
      if (!help.hidden) { closeHelp(); helpButton.focus(); }
      else if (!caption.hidden) { const previous = selectedPoint; closeCaption(); hotspots[previous]?.focus(); }
    });
    function syncFullscreen() {
      const expanded = document.fullscreenElement === stage || !!fallbackDialog?.open; stage.classList.toggle('is-expanded',expanded);
      // Keep model gestures local in both inline and expanded views.
      model.setAttribute('touch-action','none');
      fullscreenButton.setAttribute('aria-label',expanded ? '전체 화면 닫기' : '전체 화면으로 보기'); fullscreenButton.title = expanded ? '전체 화면 닫기' : '전체 화면으로 보기';
      settle();
      fullscreenButton.querySelector('svg').innerHTML = expanded ? '<path d="m6 6 12 12M6 18 18 6"/>' : '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>'; refresh();
    }
    function openFallback() {
      fallbackDialog = document.createElement('dialog'); fallbackDialog.className = 'spec-3d spec-3d-fallback'; fallbackDialog.classList.toggle('is-ready',loaded); fallbackDialog.setAttribute('aria-label','제품 3D 전체 화면');
      placeholder = document.createComment('3D fullscreen return position'); stage.before(placeholder); document.body.append(fallbackDialog); fallbackDialog.append(stage);
      savedOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
      fallbackDialog.addEventListener('close',() => {
        placeholder.replaceWith(stage); fallbackDialog.remove(); fallbackDialog = null; document.body.style.overflow = savedOverflow; syncFullscreen(); fullscreenButton.focus();
      },{once:true});
      fallbackDialog.showModal(); syncFullscreen();
    }
    fullscreenButton.addEventListener('click',async () => {
      closeHelp();
      if (fallbackDialog?.open) { fallbackDialog.close(); return; }
      if (document.fullscreenElement === stage) { await document.exitFullscreen(); return; }
      try { if (!stage.requestFullscreen) { openFallback(); return; } await stage.requestFullscreen(); }
      catch { openFallback(); }
    });
    document.addEventListener('fullscreenchange',syncFullscreen); new ResizeObserver(() => { settle(); refresh(); }).observe(model);
    document.fonts?.addEventListener('loadingdone',refresh);
  });
})();
