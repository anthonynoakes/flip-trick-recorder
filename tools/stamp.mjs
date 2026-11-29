// Stamps the published pages so a deploy shows up on the next reload.
// GitHub Pages lets browsers keep every file for 10 minutes, and Safari holds
// ES modules longer, so a new deploy could load old code. This gives each
// page an import map that adds a content hash to every module's address
// (?v=1a2b3c4d), hashes the stylesheet and the entry module the same way,
// and writes the build time into <meta name="build">. An unchanged file keeps
// its address and stays cached; a changed one gets a new address.
// Run it from the repo root before committing: node tools/stamp.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, posix } from 'node:path';

const root = process.argv[2] ?? process.cwd();
const DIRS = ['app', 'recorder', 'shared'];
const PAGES = ['app/index.html', 'recorder/index.html'];
const hash = (path) => createHash('sha1').update(readFileSync(join(root, path))).digest('hex').slice(0, 8);
const modules = DIRS.filter((d) => existsSync(join(root, d)))
  .flatMap((d) => readdirSync(join(root, d)).filter((n) => n.endsWith('.mjs')).map((n) => `${d}/${n}`));
const build = new Date().toISOString().slice(0, 16) + 'Z';

for (const page of PAGES) {
  if (!existsSync(join(root, page))) continue;
  const dir = posix.dirname(page);
  let html = readFileSync(join(root, page), 'utf8');
  const imports = {};
  for (const m of modules) {
    let spec = posix.relative(dir, m);
    if (!spec.startsWith('.')) spec = `./${spec}`;
    imports[spec] = `${spec}?v=${hash(m)}`;
  }
  const map = `<script type="importmap">${JSON.stringify({ imports })}</script>`;
  if (!html.includes('<!-- build:importmap -->')) throw new Error(`${page}: no <!-- build:importmap --> marker`);
  html = html
    .replace(/<!-- build:importmap -->[\s\S]*?<!-- \/build:importmap -->/, `<!-- build:importmap -->${map}<!-- /build:importmap -->`)
    .replace(/<meta name="build" content="[^"]*">/, `<meta name="build" content="${build}">`)
    .replace(/href="style\.css(\?v=[^"]*)?"/, `href="style.css?v=${hash(`${dir}/style.css`)}"`)
    .replace(/<script type="module" src="([\w-]+)\.mjs(\?v=[^"]*)?"><\/script>/, (_, name) => `<script type="module" src="${name}.mjs?v=${hash(`${dir}/${name}.mjs`)}"></script>`);
  writeFileSync(join(root, page), html);
  console.log(`${page}: ${Object.keys(imports).length} modules, build ${build}`);
}
