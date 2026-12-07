using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.U2D.Sprites;
using UnityEngine;

namespace Pxa.Spike
{
    public class PxaPostprocessor : AssetPostprocessor
    {
        public override uint GetVersion() => 1;

        void OnPreprocessTexture()
        {
            if (!assetPath.EndsWith(".png", System.StringComparison.OrdinalIgnoreCase)) return;
            var m = PxaManifest.TryLoad(assetPath, out var manifestPath);
            if (m == null) return;

            // Manifest-only edits must re-run this importer (S1-i). Path-based dependency goes stale after a
            // move/rename (S1 finding), so prefer the manifest GUID; fall back to path on first import.
            var mg = AssetDatabase.GUIDFromAssetPath(manifestPath);
            if (!mg.Empty()) context.DependsOnSourceAsset(mg);
            else context.DependsOnSourceAsset(manifestPath);

            var ti = (TextureImporter)assetImporter;
            if (!m.MatchesPng(assetPath))
            {
                // PNG replaced but manifest not yet (S1-j): keep previous rects, no error.
                Debug.Log($"[PXA] stale manifest for {assetPath}; keeping previous sprite rects");
                return;
            }

            ti.textureType = TextureImporterType.Sprite;
            ti.spriteImportMode = SpriteImportMode.Multiple;
            ti.spritePixelsPerUnit = m.texture.ppu;
            ti.filterMode = FilterMode.Point;
            ti.textureCompression = TextureImporterCompression.Uncompressed;
            ti.mipmapEnabled = false;
            ti.wrapMode = TextureWrapMode.Clamp;
            ti.alphaIsTransparency = true;
            ti.npotScale = TextureImporterNPOTScale.None;
            ti.maxTextureSize = NextPow2(Mathf.Max(m.texture.width, m.texture.height, 32));
            var ts = new TextureImporterSettings();
            ti.ReadTextureSettings(ts);
            ts.spriteMeshType = SpriteMeshType.FullRect;
            ti.SetTextureSettings(ts);

            var factory = new SpriteDataProviderFactories();
            factory.Init();
            var dp = factory.GetSpriteEditorDataProviderFromObject(ti);
            dp.InitSpriteEditorDataProvider();

            int texH = m.texture.height;
            var rects = new List<SpriteRect>();
            foreach (var s in m.sprites)
            {
                int x = s.rect[0], y = s.rect[1], w = s.rect[2], h = s.rect[3];
                rects.Add(new SpriteRect
                {
                    name = s.name,
                    spriteID = new GUID(s.id),
                    rect = new Rect(x, texH - y - h, w, h),          // 05 §5.3
                    alignment = SpriteAlignment.Custom,
                    pivot = new Vector2((float)s.pivot[0] / w, (float)(h - s.pivot[1]) / h),
                    border = Vector4.zero,
                });
            }
            dp.SetSpriteRects(rects.ToArray());

            var nameIds = dp.GetDataProvider<ISpriteNameFileIdDataProvider>();
            if (nameIds != null)
            {
                // Keep historical pairs (deleted frames) so a re-added name maps to its old fileID.
                var pairs = nameIds.GetNameFileIdPairs().ToDictionary(p => p.name, p => p);
                foreach (var r in rects) pairs[r.name] = new SpriteNameFileIdPair(r.name, r.spriteID);
                nameIds.SetNameFileIdPairs(pairs.Values.ToArray());
            }
            dp.Apply();
            ti.userData = "pxa:" + m.texture.sha256 + ":" + m.sprites.Length + ":" + m.sprites[0].pivot[1];
            Debug.Log($"[PXA] applied {rects.Count} rects to {assetPath} (nameFileIdProvider={(nameIds != null)})");
        }

        static int NextPow2(int v) { int p = 32; while (p < v) p <<= 1; return Mathf.Min(p, 16384); }

        static void OnPostprocessAllAssets(string[] imported, string[] deleted, string[] moved, string[] movedFrom)
        {
            // A move does not re-run OnPreprocessTexture, so the manifest dependency (path or GUID) stays bound to
            // the old location (S1-e/i finding). Re-import the PNG once after a move to re-register it.
            foreach (var mp in moved)
            {
                string png = null;
                if (mp.EndsWith(".png", System.StringComparison.OrdinalIgnoreCase)) png = mp;
                else if (mp.EndsWith(PxaManifest.Suffix)) png = mp.Substring(0, mp.Length - PxaManifest.Suffix.Length) + ".png";
                if (png != null && PxaManifest.TryLoad(png, out _) != null && System.IO.File.Exists(png))
                {
                    Debug.Log($"[PXA] moved -> reimport {png}");
                    AssetDatabase.ImportAsset(png, ImportAssetOptions.ForceUpdate);
                }
            }

            foreach (var path in imported)
            {
                if (!path.EndsWith(".png", System.StringComparison.OrdinalIgnoreCase)) continue;
                var m = PxaManifest.TryLoad(path, out _);
                if (m == null || !m.MatchesPng(path)) continue;
                PxaClipBuilder.Build(path, m);
            }
        }
    }
}
