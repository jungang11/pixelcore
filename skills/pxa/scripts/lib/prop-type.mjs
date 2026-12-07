// Is assets/<id> a prop? Its own module so build.mjs can ask without importing prop.mjs (which imports build.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { isId } from './util.mjs';

/** true when assets/<id>/asset.json says type "prop" */
export function isPropAsset(wsDir, id) {
  if (!isId(id)) return false;
  try {
    const t = fs.readFileSync(path.join(wsDir, 'assets', id, 'asset.json'), 'utf8');
    return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t)?.type === 'prop';
  } catch { return false; }
}
