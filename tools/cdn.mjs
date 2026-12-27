// After the build, before publishing: puts the files of dist/ on the branch "cdn" of the public repository and points dist/index.html
// at the copies that the free network jsDelivr serves of that exact commit. No branch is switched here, no file of the project is touched.
// If the network does not answer, the page and src/retry.js take the same files from the game's own address.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), idx = path.join(os.tmpdir(), 'cdn-index-'+process.pid);
const env = { ...process.env, GIT_DIR: path.join(root, '.git'), GIT_WORK_TREE: dist, GIT_INDEX_FILE: idx }, git = (...a) => execFileSync('git', a, { cwd: dist, env, maxBuffer: 1e8 }).toString().trim();
const html = path.join(dist, 'index.html'), h = fs.readFileSync(html, 'utf8'), main = /<script type="module" crossorigin src="\.\/(assets\/main-[\w-]+\.js)"><\/script>/.exec(h); if (!main) throw new Error('dist/index.html is already pointed at the network, or its script tag changed: build first');
const repo = git('remote', 'get-url', 'origin').match(/github\.com[/:](.+?)(?:\.git)?$/)[1]; let old = ''; try { git('fetch', '-q', 'origin', 'cdn'); old = git('rev-parse', 'FETCH_HEAD'); } catch {}
git('add', '-A', '-f', '.'); git('rm', '-q', '--cached', '--ignore-unmatch', 'index.html', 'raipur.html'); const tree = git('write-tree'); fs.rmSync(idx, { force: true });
let id = old; if (!old || git('rev-parse', old+'^{tree}') !== tree) { id = git('commit-tree', tree, ...(old ? ['-p', old] : ['-p', 'refs/remotes/origin/main']), '-m', 'Files of the published game'); execFileSync('git', ['push', '-q', 'origin', id+':refs/heads/cdn'], { cwd: root, stdio: 'inherit' }); }
const C = `https://cdn.jsdelivr.net/gh/${repo}@${id}/`, js = main[1];
fs.writeFileSync(html, h.replace(main[0], `<link rel="modulepreload" crossorigin href="${C}${js}"><script type="module" id="go">import((window.CDN || './')+'${js}').catch(e => { if (window.g) throw e; return import('./${js}'); }).catch(() => { if (!window.g) document.getElementById('go').dispatchEvent(new Event('error')); });</script>`)
  .replace('<head><meta charset="utf-8">', () => `<head><meta charset="utf-8"><link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin><script>/* fast copy of the files; after a failed start the page does without it */try { window.CDN = +sessionStorage.boot ? '' : '${C}'; } catch { window.CDN = '${C}'; }</script>`)
  .replace(/(<link rel="preload" href=")\.\/((?:assets\/rapier|raipur\/data)[^"]+)/g, (_, a, f) => a+C+f));
console.log(C);
