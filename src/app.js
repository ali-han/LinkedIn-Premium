(function () {
  var clock = document.querySelector('.clock');
  if (!clock) return;
  var end = Date.parse(clock.getAttribute('data-expires'));
  if (isNaN(end)) return;
  var cells = {};
  ['d', 'h', 'm', 's'].forEach(function (u) {
    cells[u] = clock.querySelector('[data-u="' + u + '"]');
  });
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  var timer;
  function tick() {
    var left = end - Date.now();
    if (left <= 0) {
      document.documentElement.setAttribute('data-state', 'expired');
      clearInterval(timer);
      return;
    }
    var s = Math.floor(left / 1000);
    cells.d.textContent = Math.floor(s / 86400);
    cells.h.textContent = pad(Math.floor(s % 86400 / 3600));
    cells.m.textContent = pad(Math.floor(s % 3600 / 60));
    cells.s.textContent = pad(s % 60);
  }
  tick();
  timer = setInterval(tick, 1000);
})();
