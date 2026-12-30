#!/usr/bin/env node
// Stable .meta files for the Unity package skeleton(s) under unity/ (Node >= 22, no dependencies).
//
//   node tools/unity-meta.mjs [--check]
//
// A package installed from a git URL is read-only: Unity cannot write .meta files into it, so every file and folder
// needs a committed .meta. The GUID is fixed: md5 of the repository-relative POSIX path (32 hex), e.g.
// md5("unity/com.pixelcoreunity.pxa/package.json"). Renaming or moving a file therefore changes its GUID — do it
// before anything references the asset. --check reports missing or different .meta files (exit 1) and writes nothing.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const guidOf = (rel) => crypto.createHash('md5').update(rel).digest('hex');

/** importer block by asset kind (Unity 6 defaults) */
function importer(rel, isDir) {
  if (isDir) return 'folderAsset: yes\nDefaultImporter';
  if (rel.endsWith('/package.json')) return 'PackageManifestImporter';
  if (/\.asmdef$/.test(rel) || /\.asmref$/.test(rel)) return 'AssemblyDefinitionImporter';
  if (/\.(md|txt|json|xml|bytes|csv|yaml)$/i.test(rel)) return 'TextScriptImporter';
  if (/\.cs$/.test(rel)) return 'MonoImporter';
  if (/\.shader$/.test(rel)) return 'ShaderImporter';
  if (/\.mat$/.test(rel)) return 'NativeFormatImporter';
  return 'DefaultImporter';
}

/** the .meta text for a repository-relative path */
export function metaText(rel, isDir) {
  const imp = importer(rel, isDir);
  const name = imp.split('\n').pop();
  const extra = name === 'MonoImporter' ? '  serializedVersion: 2\n  defaultReferences: []\n  executionOrder: 0\n  icon: {instanceID: 0}\n'
    : name === 'ShaderImporter' ? '  defaultTextures: []\n  nonModifiableTextures: []\n'
    : name === 'NativeFormatImporter' ? '  mainObjectFileID: 2100000\n' : '';
  return `fileFormatVersion: 2\nguid: ${guidOf(rel)}\n${imp}:\n  externalObjects: {}\n${extra}  userData: \n  assetBundleName: \n  assetBundleVariant: \n`;
}

/** every asset (file or folder) below each package folder in unity/, with its expected .meta */
export function expected(root = ROOT) {
  const out = [];
  const unity = path.join(root, 'unity');
  if (!fs.existsSync(unity)) return out;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      // package samples (<package>/Samples~/<sample>/…): Unity copies a sample's contents into Assets on import, so
      // they carry fixed .meta files too (stable script GUIDs for scenes made with them); Samples~ and the sample
      // folder itself are not copied and get none
      if (e.isDirectory() && e.name === 'Samples~' && path.dirname(dir) === unity) {
        const samples = path.join(dir, e.name);
        for (const s of fs.readdirSync(samples, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)))
          if (s.isDirectory() && !s.name.startsWith('.')) walk(path.join(samples, s.name));
        continue;
      }
      if (e.name.startsWith('.') || e.name.endsWith('.meta') || e.name.endsWith('~')) continue;   // Unity skips these too
      const abs = path.join(dir, e.name), rel = path.relative(root, abs).split(path.sep).join('/');
      const meta = abs + '.meta';
      let text = metaText(rel, e.isDirectory());
      if (rel.includes('/Samples~/') && /\.png$/i.test(rel)) {
        // 스프라이트의 픽셀 설정과 보조 텍스처 연결은 Unity에서 저장한 값을 유지한다.
        const saved = fs.readFileSync(meta, 'utf8').replace(/\r\n/g, '\n');
        if (!/^TextureImporter:$/m.test(saved) || !/^guid: [a-f0-9]{32}$/m.test(saved))
          throw new Error(`${rel}.meta: Save the texture settings in Unity first.`);
        text = saved.replace(/^guid: [a-f0-9]{32}$/m, `guid: ${guidOf(rel)}`);
      }
      out.push({ rel, meta, text });
      if (e.isDirectory()) walk(abs);
    }
  };
  for (const p of fs.readdirSync(unity, { withFileTypes: true })) if (p.isDirectory() && !p.name.startsWith('.')) walk(path.join(unity, p.name));
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let bad = 0, wrote = 0;
  for (const x of expected()) {
    let cur = null;
    try { cur = fs.readFileSync(x.meta, 'utf8').replace(/\r\n/g, '\n'); } catch { /* missing */ }
    if (cur === x.text) continue;
    if (check) { bad++; console.log(`${cur === null ? 'missing  ' : 'different'} ${x.rel}.meta`); }
    else { fs.writeFileSync(x.meta, x.text); wrote++; console.log(`wrote ${x.rel}.meta`); }
  }
  console.log(check ? `unity-meta: ${bad ? 'FAIL' : 'PASS'} (${bad} problem(s))` : `unity-meta: ${wrote} written`);
  process.exit(bad ? 1 : 0);
}
