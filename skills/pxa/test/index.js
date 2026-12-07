// Entry for `node --test skills/pxa/test`: Node resolves a directory argument as a module (this file), so it loads
// every *.test.mjs here. (`node --test "skills/pxa/test/*.test.mjs"` runs the same files one process each.)
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  for (const f of fs.readdirSync(__dirname).filter((n) => n.endsWith('.test.mjs')).sort()) {
    await import(pathToFileURL(path.join(__dirname, f)).href);
  }
})();
