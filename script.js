(function () {
  'use strict';

  // 1. Motor de Rolagem Cinematográfica (Scroll-Driven Frame Sequence)
  var cine = document.getElementById('abertura');
  var canvas = cine ? cine.querySelector('.cine-canvas') : null;
  var progressBar = document.getElementById('cine-progresso-barra');
  var prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isMobile = window.matchMedia('(max-width: 767px)').matches;

  var ctx = cine && canvas && !prefersReduced ? canvas.getContext('2d') : null;
  if (ctx) {
    var totalFrames = 150;
    var pattern = isMobile
      ? 'assets/frames/mobile/f_{n}.jpg'
      : 'assets/frames/desktop/f_{n}.jpg';
    var frameSrc = function (index) {
      return pattern.replace('{n}', String(index + 1).padStart(4, '0'));
    };

    var frames = new Array(totalFrames);
    var momentos = Array.prototype.slice.call(cine.querySelectorAll('.cine-momento'));
    var targetFrame = 0;
    var currentFrame = 0;
    var drawnFrame = -1;
    var rafId = null;
    var activeSide = '';

    var isReady = function (i) {
      return frames[i] && frames[i].complete && frames[i].naturalWidth > 0;
    };

    var nearestLoaded = function (index) {
      for (var d = 0; d < totalFrames; d += 1) {
        if (index - d >= 0 && isReady(index - d)) return index - d;
        if (index + d < totalFrames && isReady(index + d)) return index + d;
      }
      return -1;
    };

    var drawFrame = function (index, force) {
      var nearest = nearestLoaded(index);
      if (nearest < 0 || (nearest === drawnFrame && !force)) return;

      var img = frames[nearest];
      var cw = canvas.width;
      var ch = canvas.height;
      if (!cw || !ch) return;

      var scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      var drawW = img.naturalWidth * scale;
      var drawH = img.naturalHeight * scale;
      var offsetX = (cw - drawW) / 2;
      var offsetY = (ch - drawH) / 2;

      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
      drawnFrame = nearest;
      canvas.classList.add('is-ready');
    };

    var pending = 0;
    var maxPending = 4;
    var loadingStarted = false;
    var loadFrame = function (i) {
      if (frames[i]) return frames[i];
      var img = new Image();
      img.decoding = 'async';
      frames[i] = img;
      pending += 1;
      var settled = function () {
        pending -= 1;
        if (loadingStarted) loadBatch();
      };
      img.onload = function () {
        if (Math.round(currentFrame) === i || drawnFrame === -1) {
          drawFrame(i, true);
        }
        settled();
      };
      img.onerror = settled;
      img.src = frameSrc(i);
      return img;
    };

    // Prioridade inicial para o poster; os demais frames só são solicitados ao rolar.
    // A sequência completa usa a mesma ordem de resolução, com até quatro requisições simultâneas.
    loadFrame(0);
    var queue = [];
    var seen = new Set([0]);
    [8, 4, 2, 1].forEach(function (step) {
      for (var i = 0; i < totalFrames; i += step) {
        if (!seen.has(i)) {
          seen.add(i);
          queue.push(i);
        }
      }
    });

    var qIdx = 0;
    function loadBatch() {
      while (pending < maxPending && qIdx < queue.length) {
        loadFrame(queue[qIdx]);
        qIdx += 1;
      }
    }

    var getProgress = function () {
      var rect = cine.getBoundingClientRect();
      var headerOffset = 68;
      var travel = cine.offsetHeight - window.innerHeight;
      var raw = (headerOffset - rect.top) / (travel || 1);
      return Math.min(1, Math.max(0, raw));
    };

    var updateMoments = function (progress) {
      var side = 'esquerda';
      momentos.forEach(function (m) {
        var from = parseFloat(m.getAttribute('data-de') || '0');
        var to = parseFloat(m.getAttribute('data-ate') || '1');
        var active = progress >= from && (progress < to || (to >= 1 && progress >= 0.99));
        m.classList.toggle('is-active', active);
        m.inert = !active;
        if (active) {
          side = m.getAttribute('data-lado') || side;
        }
      });

      if (side !== activeSide) {
        cine.setAttribute('data-lado', side);
        activeSide = side;
      }

      if (progressBar) {
        progressBar.style.width = (progress * 100).toFixed(2) + '%';
      }
    };

    var tick = function () {
      var p = getProgress();
      targetFrame = p * (totalFrames - 1);
      currentFrame += (targetFrame - currentFrame) * 0.2;

      if (Math.abs(targetFrame - currentFrame) < 0.04) {
        currentFrame = targetFrame;
      }

      drawFrame(Math.round(currentFrame), false);
      updateMoments(currentFrame / (totalFrames - 1));

      if (Math.abs(targetFrame - currentFrame) >= 0.04) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    var requestTick = function () {
      // Priorize o quadro correspondente ao primeiro gesto, preservando o poster como fallback.
      if (!loadingStarted && cine.getBoundingClientRect().bottom > 0) {
        loadingStarted = true;
        var firstTarget = Math.round(getProgress() * (totalFrames - 1));
        if (!frames[firstTarget] && pending < maxPending) loadFrame(firstTarget);
        loadBatch();
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    var resizeCanvas = function () {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      drawnFrame = -1;
      drawFrame(Math.round(currentFrame), true);
      updateMoments(getProgress());
    };

    window.addEventListener('scroll', requestTick, { passive: true });
    window.addEventListener('resize', resizeCanvas, { passive: true });
    resizeCanvas();
  }

  // 2. Menu mobile acessível
  var menuToggle = document.querySelector('.menu-toggle');
  var mobileMenu = document.getElementById('mobile-menu');

  if (menuToggle && mobileMenu) {
    var closeMenu = function () {
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Abrir menu de navegação');
      mobileMenu.hidden = true;
    };

    menuToggle.addEventListener('click', function () {
      var isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      if (isOpen) {
        closeMenu();
      } else {
        menuToggle.setAttribute('aria-expanded', 'true');
        menuToggle.setAttribute('aria-label', 'Fechar menu de navegação');
        mobileMenu.hidden = false;
      }
    });

    mobileMenu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menuToggle.focus();
      }
    });
  }

  // 3. Filtro do Catálogo de Protocolos
  var filterTabs = document.querySelectorAll('.filter-tab');
  var protocolCards = document.querySelectorAll('.protocol-card');
  var catalogStatus = document.getElementById('catalog-status');
  var jumpLinks = document.querySelectorAll('[data-filter-jump]');

  var applyFilter = function (category) {
    var visibleCount = 0;

    filterTabs.forEach(function (tab) {
      var isMatch = tab.getAttribute('data-filter') === category;
      tab.classList.toggle('is-active', isMatch);
      tab.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });

    protocolCards.forEach(function (card) {
      var cardCategory = card.getAttribute('data-category');
      var shouldShow = category === 'todos' || cardCategory === category;
      card.hidden = !shouldShow;
      if (shouldShow) {
        visibleCount += 1;
      }
    });

    if (catalogStatus) {
      catalogStatus.textContent =
        visibleCount === 1
          ? 'Exibindo 1 serviço disponível'
          : 'Exibindo ' + visibleCount + ' serviços disponíveis';
    }
  };

  filterTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      applyFilter(tab.getAttribute('data-filter'));
    });
  });

  jumpLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      var targetCategory = link.getAttribute('data-filter-jump');
      if (targetCategory) {
        applyFilter(targetCategory);
      }
    });
  });
})();
