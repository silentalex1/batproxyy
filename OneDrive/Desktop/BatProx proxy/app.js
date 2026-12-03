(function () {
  var intro = document.getElementById('intro');
  var page = document.getElementById('page');
  var bar = document.querySelector('#progress span');
  var topBtn = document.getElementById('topBtn');
  var opened = false;

  var reduceMotion = false;
  try {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    reduceMotion = false;
  }

  var supportsClip = false;
  try {
    supportsClip = typeof page.animate === 'function' && CSS.supports('clip-path', 'circle(10px at 10px 10px)');
  } catch (e) {
    supportsClip = false;
  }

  function startReveals() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    items.forEach(function (el, i) {
      var rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        el.style.transitionDelay = (0.12 + i * 0.12) + 's';
        requestAnimationFrame(function () { el.classList.add('is-visible'); });
        el.addEventListener('transitionend', function clear() {
          el.style.transitionDelay = '';
          el.removeEventListener('transitionend', clear);
        });
      } else {
        io.observe(el);
      }
    });
  }

  function updateProgress() {
    if (!bar) return;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.transform = 'scaleX(' + p + ')';
  }

  function finishOpen() {
    document.body.classList.remove('is-locked');
    page.style.clipPath = '';
    if (intro && intro.parentNode) intro.parentNode.removeChild(intro);
    updateProgress();
  }

  function open(x, y) {
    if (opened) return;
    opened = true;
    window.scrollTo(0, 0);
    page.removeAttribute('aria-hidden');
    page.classList.add('is-open');
    intro.classList.add('is-leaving');
    intro.setAttribute('aria-hidden', 'true');

    if (reduceMotion || !supportsClip) {
      var fade = typeof page.animate === 'function'
        ? page.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduceMotion ? 1 : 500, easing: 'ease-out', fill: 'both' })
        : null;
      startReveals();
      if (fade) fade.onfinish = finishOpen;
      else finishOpen();
      return;
    }

    var w = window.innerWidth;
    var h = window.innerHeight;
    var cx = typeof x === 'number' ? x : w / 2;
    var cy = typeof y === 'number' ? y : h / 2;
    var radius = Math.ceil(Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy))) + 2;

    page.style.zIndex = '30';
    page.style.transformOrigin = cx + 'px ' + cy + 'px';
    var anim = page.animate(
      [
        { clipPath: 'circle(0px at ' + cx + 'px ' + cy + 'px)' },
        { clipPath: 'circle(' + radius + 'px at ' + cx + 'px ' + cy + 'px)' }
      ],
      { duration: 1100, delay: 260, easing: 'cubic-bezier(0.76, 0, 0.24, 1)', fill: 'both' }
    );
    page.animate(
      [{ transform: 'scale(1.04)' }, { transform: 'scale(1)' }],
      { duration: 1400, delay: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
    );
    setTimeout(startReveals, 700);
    anim.onfinish = function () {
      anim.cancel();
      page.getAnimations().forEach(function (a) { a.cancel(); });
      page.style.zIndex = '';
      page.style.transformOrigin = '';
      finishOpen();
    };
  }

  intro.addEventListener('click', function (e) {
    open(e.clientX, e.clientY);
  });

  intro.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (!opened && (e.key === 'Enter' || e.key === ' ') && e.target === document.body) {
      e.preventDefault();
      open();
    }
  });

  window.addEventListener('scroll', function () {
    if (opened) requestAnimationFrame(updateProgress);
  }, { passive: true });

  window.addEventListener('resize', function () {
    if (opened) updateProgress();
  });

  if (topBtn) {
    topBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }
})();
