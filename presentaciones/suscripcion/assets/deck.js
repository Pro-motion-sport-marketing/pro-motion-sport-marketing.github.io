(function () {
  var lams = [].slice.call(document.querySelectorAll('.lam'));
  var n = document.getElementById('n');
  function actual() {
    var y = window.scrollY + window.innerHeight / 2, i = 0;
    lams.forEach(function (l, k) { if (l.offsetTop <= y) i = k; });
    return i;
  }
  function ir(i) {
    i = Math.max(0, Math.min(lams.length - 1, i));
    window.scrollTo({ top: lams[i].offsetTop, behavior: 'smooth' });
  }
  function pinta() { n.textContent = ('0' + (actual() + 1)).slice(-2); }
  window.addEventListener('scroll', pinta, { passive: true });
  document.getElementById('ant').addEventListener('click', function () { ir(actual() - 1); });
  document.getElementById('sig').addEventListener('click', function () { ir(actual() + 1); });
  document.addEventListener('keydown', function (e) {
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].indexOf(e.key) > -1) { e.preventDefault(); ir(actual() + 1); }
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].indexOf(e.key) > -1) { e.preventDefault(); ir(actual() - 1); }
  });
  pinta();
})();
