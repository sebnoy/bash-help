// Copie la page dans dist/, le dossier que Tauri intègre à l'application.
const fs = require('node:fs');

fs.rmSync('dist', { recursive: true, force: true });
for (const f of ['index.html', 'style.css', 'src']) fs.cpSync(f, `dist/${f}`, { recursive: true });
