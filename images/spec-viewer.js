(function () {
  'use strict';

  document.querySelectorAll('.spec-3d').forEach(function (viewer) {
    var model = viewer.querySelector('model-viewer');
    var status = viewer.querySelector('.spec-3d-status');
    var buttons = viewer.querySelectorAll('[data-orbit]');
    var helpButton = viewer.querySelector('[data-viewer-help]');
    var help = viewer.querySelector('.spec-3d-help');
    var initialOrbit = model.getAttribute('camera-orbit');
    var initialFov = model.getAttribute('field-of-view');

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
        model.cameraOrbit = button.getAttribute('data-orbit');
        model.fieldOfView = initialFov;
        selectAngle(button);
      });
    });

    model.addEventListener('camera-change', function (event) {
      if (event.detail.source === 'user-interaction') selectAngle(null);
    });

    viewer.querySelector('[data-viewer-reset]').addEventListener('click', function () {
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
