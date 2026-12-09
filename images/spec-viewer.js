(function () {
  'use strict';

  // 제품 스펙 360° VIEW
  // 회전은 축을 고정하지 않는다 (2026-12-09 캡틴: 축 고정 해제 버전 사용).
  // model-viewer 의 camera-controls 대신 드래그 방향 그대로 제품을 돌린다 (위아래로 끝까지 넘어가도 됨).
  var mul = function (a, b) {
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
  };
  var axisQuat = function (v, t) {
    var s = Math.sin(t / 2);
    return [v[0] * s, v[1] * s, v[2] * s, Math.cos(t / 2)];
  };
  var deg = function (v) { return (v * 180 / Math.PI).toFixed(3) + 'deg'; };

  document.querySelectorAll('.spec-3d').forEach(function (viewer) {
    var model = viewer.querySelector('model-viewer');
    var status = viewer.querySelector('.spec-3d-status');
    var buttons = viewer.querySelectorAll('[data-orbit]');
    var helpButton = viewer.querySelector('[data-viewer-help]');
    var help = viewer.querySelector('.spec-3d-help');
    var initialOrbit = model.getAttribute('camera-orbit');
    var initialFov = model.getAttribute('field-of-view');

    // ---------- 자유 회전 ----------
    var q = [0, 0, 0, 1], baseRadius = 0, center = null;
    var pointers = new Map(), pinchStart = 0, pinchRadius = 0;
    model.removeAttribute('camera-controls');
    model.style.touchAction = 'none';
    model.style.cursor = 'grab';
    model.interpolationDecay = 30;

    function apply() {
      var x = q[0], y = q[1], z = q[2], w = q[3];
      var m11 = 1 - 2 * (y * y + z * z), m13 = 2 * (x * z + w * y), m21 = 2 * (x * y + w * z), m22 = 1 - 2 * (x * x + z * z),
        m23 = 2 * (y * z - w * x), m31 = 2 * (x * z - w * y), m33 = 1 - 2 * (x * x + y * y);
      var c = Math.max(-1, Math.min(1, m23)), ex = Math.asin(-c), ey, ez;
      if (Math.abs(c) < 0.9999999) { ey = Math.atan2(m13, m33); ez = Math.atan2(m21, m22); }
      else { ey = Math.atan2(-m31, m11); ez = 0; }
      if (!center) { var b = model.getBoundingBoxCenter(); center = [b.x, b.y, b.z]; }
      model.orientation = deg(ez) + ' ' + deg(ex) + ' ' + deg(ey);
      // 제품 가운데가 화면 가운데에 남도록 카메라 목표점도 같이 돌린다
      var v = center, t1 = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
      var p = [v[0] + w * t1[0] + y * t1[2] - z * t1[1], v[1] + w * t1[1] + z * t1[0] - x * t1[2], v[2] + w * t1[2] + x * t1[1] - y * t1[0]];
      model.cameraTarget = p[0] + 'm ' + p[1] + 'm ' + p[2] + 'm';
    }
    function turn(dx, dy) {
      var o = model.getCameraOrbit(), t = o.theta, ph = o.phi;
      var D = [Math.sin(ph) * Math.sin(t), Math.cos(ph), Math.sin(ph) * Math.cos(t)], R = [Math.cos(t), 0, -Math.sin(t)];
      var U = [D[1] * R[2], D[2] * R[0] - D[0] * R[2], -D[1] * R[0]], k = Math.PI / Math.max(200, model.clientHeight);
      q = mul(axisQuat(R, dy * k), mul(axisQuat(U, dx * k), q));
      var n = Math.hypot(q[0], q[1], q[2], q[3]);
      q = q.map(function (v) { return v / n; });
      apply();
    }
    function zoom(r) {
      var o = model.getCameraOrbit();
      if (!baseRadius) baseRadius = o.radius;
      r = Math.max(baseRadius * 0.35, Math.min(baseRadius * 2.2, r));
      model.cameraOrbit = o.theta + 'rad ' + o.phi + 'rad ' + r + 'm';
    }
    function userStarted() {
      model.removeAttribute('auto-rotate');
      selectAngle(null);
    }
    function resetTurn() {
      q = [0, 0, 0, 1];
      if (model.loaded) apply();
    }
    var pinchDistance = function () {
      var a = Array.from(pointers.values());
      return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
    };
    model.addEventListener('pointerdown', function (e) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { model.setPointerCapture(e.pointerId); } catch (_) {}
      model.style.cursor = 'grabbing';
      userStarted();
      if (pointers.size === 2) { pinchStart = pinchDistance(); pinchRadius = model.getCameraOrbit().radius; }
    });
    model.addEventListener('pointermove', function (e) {
      var s = pointers.get(e.pointerId);
      if (!s || !model.loaded) return;
      var dx = e.clientX - s.x, dy = e.clientY - s.y;
      s.x = e.clientX; s.y = e.clientY;
      if (pointers.size === 1) turn(dx, dy);
      else if (pointers.size === 2 && pinchStart) zoom(pinchRadius * pinchStart / Math.max(1, pinchDistance()));
    });
    var up = function (e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchStart = 0;
      if (!pointers.size) model.style.cursor = 'grab';
    };
    model.addEventListener('pointerup', up);
    model.addEventListener('pointercancel', up);
    model.addEventListener('wheel', function (e) {
      if (!model.loaded) return;
      e.preventDefault();
      userStarted();
      zoom(model.getCameraOrbit().radius * Math.exp(e.deltaY * 0.0015));
    }, { passive: false });
    model.addEventListener('dblclick', function () { resetTurn(); });
    // 방향키로 회전, +/- 로 확대·축소 (camera-controls 를 쓰지 않으므로 직접 처리)
    model.addEventListener('keydown', function (e) {
      if (!model.loaded) return;
      var step = 24, keys = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (keys[e.key]) { e.preventDefault(); userStarted(); turn(keys[e.key][0], keys[e.key][1]); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); userStarted(); zoom(model.getCameraOrbit().radius * 0.85); }
      else if (e.key === '-') { e.preventDefault(); userStarted(); zoom(model.getCameraOrbit().radius / 0.85); }
    });

    // ---------- 도구 막대·안내 ----------
    function selectAngle(button) {
      buttons.forEach(function (item) {
        item.setAttribute('aria-pressed', String(item === button));
      });
    }

    function setReady() {
      viewer.classList.add('is-ready');
      status.textContent = '3D 제품을 자유롭게 돌려보세요.';
      viewer.querySelectorAll('[data-orbit], [data-viewer-reset]').forEach(function (button) {
        button.disabled = false;
      });
    }

    model.addEventListener('load', setReady);
    if (model.loaded) setReady();
    model.addEventListener('error', function () {
      viewer.classList.remove('is-ready');
      status.textContent = '3D 제품을 불러오지 못했습니다. 페이지를 새로고침해 주세요.';
      viewer.querySelectorAll('[data-orbit], [data-viewer-reset]').forEach(function (button) {
        button.disabled = true;
      });
    });

    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        model.removeAttribute('auto-rotate');
        resetTurn();
        model.cameraOrbit = button.getAttribute('data-orbit');
        model.fieldOfView = initialFov;
        selectAngle(button);
      });
    });

    viewer.querySelector('[data-viewer-reset]').addEventListener('click', function () {
      model.removeAttribute('auto-rotate');
      resetTurn();
      model.cameraOrbit = initialOrbit;
      model.fieldOfView = initialFov;
      selectAngle(null);
    });

    function closeHelp() {
      help.hidden = true;
      helpButton.setAttribute('aria-expanded', 'false');
    }

    helpButton.addEventListener('click', function () {
      help.hidden = !help.hidden;
      helpButton.setAttribute('aria-expanded', String(!help.hidden));
    });
    viewer.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeHelp();
        helpButton.focus();
      }
    });
    document.addEventListener('click', function (event) {
      if (!help.contains(event.target) && !helpButton.contains(event.target)) closeHelp();
    });
  });
})();
