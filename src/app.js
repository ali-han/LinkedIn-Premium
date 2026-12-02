(function () {
  var clock = document.querySelector('.clock');
  if (!clock) return;
  var end = Date.parse(clock.getAttribute('data-expires'));
  if (isNaN(end)) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function makeDigit() {
    var el = document.createElement('span');
    el.className = 'fd';
    el.innerHTML =
      '<span class="h u"><span>0</span></span><span class="h l"><span>0</span></span>' +
      '<span class="h fu"><span>0</span></span><span class="h fl"><span>0</span></span>';
    return el;
  }
  function txt(el, cls, v) { el.querySelector('.' + cls + ' > span').textContent = v; }

  function setDigit(el, v) {
    if (el._v === v) return;
    if (el._v === undefined || reduce) {
      txt(el, 'u', v); txt(el, 'l', v);
      el._v = v;
      return;
    }
    var old = el._v;
    txt(el, 'u', v);      // new top half appears behind the falling flap
    txt(el, 'fu', old);   // old top half falls away
    txt(el, 'fl', v);     // new bottom half swings down
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      txt(el, 'l', v);
      el.classList.remove('go');
    }, 580);
    el._v = v;
  }

  var groups = {};
  ['d', 'h', 'm', 's'].forEach(function (u) {
    var g = clock.querySelector('[data-u="' + u + '"]');
    groups[u] = { pair: g.querySelector('.pair'), digits: [] };
  });

  function setGroup(u, value) {
    var str = String(value);
    if (str.length < 2) str = '0' + str;
    var g = groups[u];
    while (g.digits.length < str.length) {
      var d = makeDigit();
      g.pair.appendChild(d);
      g.digits.push(d);
    }
    for (var i = 0; i < str.length; i++) setDigit(g.digits[i], str.charAt(i));
  }

  var timer;
  function tick() {
    var left = end - Date.now();
    if (left <= 0) {
      document.documentElement.setAttribute('data-state', 'expired');
      clearInterval(timer);
      return;
    }
    var s = Math.floor(left / 1000);
    setGroup('d', Math.floor(s / 86400));
    setGroup('h', Math.floor(s % 86400 / 3600));
    setGroup('m', Math.floor(s % 3600 / 60));
    setGroup('s', s % 60);
  }
  tick();
  timer = setInterval(tick, 1000);
})();
