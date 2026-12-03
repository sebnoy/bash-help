// Le français est la langue de référence : chaque texte français sert de clé dans en.js.
// tr('texte') ou tr`texte ${valeur}` (clé : « texte {0} »).
(function (root) {
  const node = typeof module === 'object' && module.exports;
  const english = node ? require('./en.js') : root.BashHelpEnglish;
  let lang = 'fr';
  try {
    lang = (node ? process.env.BASH_HELP_LANG : localStorage.getItem('bash-help.langue')) || 'fr';
  } catch { /* stockage bloqué : français */ }

  function tr(text, ...values) {
    const key = Array.isArray(text) ? text.reduce((a, s, i) => `${a}{${i - 1}}${s}`) : text;
    const found = lang === 'en' && Object.hasOwn(english, key) ? english[key] : key;
    return Array.isArray(text) ? found.replace(/\{(\d)\}/g, (_, i) => values[i]) : found;
  }
  const api = { tr, lang, english };
  if (node) module.exports = api;
  else root.BashHelpI18n = api;
})(globalThis);
