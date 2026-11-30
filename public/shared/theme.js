// Применяет сохранённую тему до отрисовки страницы (без мигания).
(function () {
  try {
    var t = localStorage.getItem('cn-theme');
    if (t && /^(midnight|ivory|burgundy|graphite)$/.test(t)) document.documentElement.setAttribute('data-theme', t);
  } catch (e) {}
})();
