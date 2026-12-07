// Decodes meshopt-compressed CC0 GLBs (Kenney / Quaternius) into plain GLBs that Godot 4 can import.
// Usage: node prepare_assets.mjs <srcLibraryDir> <outDir> id1 id2 ...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const [src, out, ...ids] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(out, { recursive: true });
const sizes = {};
for (const id of ids) {
  const f = path.join(src, 'lowpoly', id + '.glb');
  const doc = await io.read(f);
  await doc.transform(dequantize());
  // drop meshopt extension so the output is plain glTF
  for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === 'EXT_meshopt_compression') ext.dispose();
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const a = prim.getAttribute('POSITION'); if (!a) continue;
    const mn = a.getMin([]), mx = a.getMax([]);
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], mn[i]); max[i] = Math.max(max[i], mx[i]); }
  }
  sizes[id] = { min, max, anims: doc.getRoot().listAnimations().map(a => a.getName()).slice(0, 40) };
  await io.write(path.join(out, id + '.glb'), doc);
  console.log('ok', id, (fs.statSync(path.join(out, id + '.glb')).size / 1024).toFixed(0) + 'KB');
}
fs.writeFileSync(path.join(out, '_bounds.json'), JSON.stringify(sizes, null, 1));
