// Применяет сохранённую тему до отрисовки страницы (без мигания).
(function () {
  try {
    var t = localStorage.getItem('cn-theme');
    if (t && /^(midnight|ivory|burgundy|graphite|chinese|newyear|cosmic|aurora|sakura|cyber|premium|chinamodern|minimal|future|shanghai|alpine)$/.test(t)) document.documentElement.setAttribute('data-theme', t);
  } catch (e) {}
})();
