/* Gedeelde regels voor de extra afleveringen (eigen.html en beheer.html) */
(function () {
  'use strict';
  var BEWAAR_DAGEN = 10;

  function vandaag() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function plusDagen(isoDatum, n) {
    var p = isoDatum.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2] + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  /* 'gepland' (datum nog niet bereikt), 'online' of 'verlopen' (tien dagen na de datum) */
  function status(ep, today) {
    today = today || vandaag();
    if (ep.date > today) return 'gepland';
    if (plusDagen(ep.date, BEWAAR_DAGEN) <= today) return 'verlopen';
    return 'online';
  }
  function laatsteDag(ep) { return plusDagen(ep.date, BEWAAR_DAGEN - 1); }

  window.EIGEN = { BEWAAR_DAGEN: BEWAAR_DAGEN, vandaag: vandaag, status: status, laatsteDag: laatsteDag };
})();
