using System.Collections.Generic;
using UnityEditor;
using UnityEditor.U2D.Sprites;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>Applies a manifest to a TextureImporter: import settings, sprite rects with stable IDs, userData key.</summary>
    public static class PxaTextureImport
    {
        /// <summary>Bump when the import result for the same manifest changes (forces a reimport of PXA sheets only).</summary>
        public const int ImportVersion = 1;
        const string UserDataPrefix = "pxa;";

        // No spaces: the .meta YAML writer folds long scalars at spaces.
        public static string UserDataFor(string contentKey) => UserDataPrefix + "v" + ImportVersion + ";" + contentKey;

        /// <summary>The content key recorded by the last successful apply, or null.</summary>
        public static string AppliedKey(TextureImporter ti)
        {
            var u = ti != null ? ti.userData : null;
            if (string.IsNullOrEmpty(u) || !u.StartsWith(UserDataPrefix, System.StringComparison.Ordinal)) return null;
            return u;
        }

        /// <summary>True for PXA userData written by another <see cref="ImportVersion"/>.</summary>
        public static bool IsOutdated(string userData) =>
            !string.IsNullOrEmpty(userData) && userData.StartsWith(UserDataPrefix, System.StringComparison.Ordinal)
            && !userData.StartsWith(UserDataPrefix + "v" + ImportVersion + ";", System.StringComparison.Ordinal);

        public const string SliceOnImportKey = "SpriteEditor.SliceOnImport";   // com.unity.2d.sprite SpriteEditorMenuSetting

        public static bool IsApplied(TextureImporter ti, PxaManifest m) =>
            m != null && m.ContentKey != null && AppliedKey(ti) == UserDataFor(m.ContentKey);

        public static float PixelsPerUnit(PxaManifest m, PxaSettings s) => m.Texture.Ppu > 0 ? m.Texture.Ppu : s.defaultPixelsPerUnit;

        /// <summary>
        /// Call from OnPreprocessTexture only (the data provider writes into the importer being imported).
        /// Returns true when the Sprite Editor "Slice on Import" flag was on and has been cleared.
        /// </summary>
        public static bool Apply(TextureImporter ti, PxaManifest m, PxaSettings settings)
        {
            ti.textureType = TextureImporterType.Sprite;
            ti.spriteImportMode = SpriteImportMode.Multiple;
            ti.spritePixelsPerUnit = PixelsPerUnit(m, settings);
            ti.filterMode = FilterMode.Point;
            ti.textureCompression = TextureImporterCompression.Uncompressed;
            ti.mipmapEnabled = false;
            ti.wrapMode = TextureWrapMode.Clamp;
            ti.sRGBTexture = true;
            ti.alphaSource = TextureImporterAlphaSource.FromInput;
            ti.alphaIsTransparency = true;   // binary and soft alpha (05 §10); soft keeps it by contract
            ti.npotScale = TextureImporterNPOTScale.None;
            ti.maxTextureSize = PxaManifest.NextPow2(Mathf.Max(m.Texture.Width, m.Texture.Height));
            var ts = new TextureImporterSettings();
            ti.ReadTextureSettings(ts);
            ts.spriteMeshType = SpriteMeshType.FullRect;
            ti.SetTextureSettings(ts);

            var factory = new SpriteDataProviderFactories();
            factory.Init();
            var dp = factory.GetSpriteEditorDataProviderFromObject(ti);
            dp.InitSpriteEditorDataProvider();

            int texH = m.Texture.Height;
            var rects = new SpriteRect[m.Sprites.Length];
            for (int i = 0; i < rects.Length; i++)
            {
                var s = m.Sprites[i];
                rects[i] = new SpriteRect
                {
                    name = s.Name,
                    spriteID = new GUID(s.Id),
                    rect = PxaCoordinates.ToUnityRect(s.X, s.Y, s.W, s.H, texH),
                    alignment = SpriteAlignment.Custom,
                    pivot = PxaCoordinates.ToUnityPivot(s.PivotX, s.PivotY, s.W, s.H),
                    border = Vector4.zero,
                };
            }
            dp.SetSpriteRects(rects);

            // After SetSpriteRects, before Apply (S1 §4). Keep the pairs of deleted frames so that a name added back
            // later gets its old fileID and the references come back (S1-d2).
            var nameIds = dp.GetDataProvider<ISpriteNameFileIdDataProvider>();
            if (nameIds != null)
            {
                var pairs = new Dictionary<string, SpriteNameFileIdPair>();
                var order = new List<string>();
                foreach (var p in nameIds.GetNameFileIdPairs())
                {
                    if (!pairs.ContainsKey(p.name)) order.Add(p.name);
                    pairs[p.name] = p;
                }
                for (int i = 0; i < rects.Length; i++)
                {
                    if (!pairs.ContainsKey(rects[i].name)) order.Add(rects[i].name);
                    pairs[rects[i].name] = new SpriteNameFileIdPair(rects[i].name, rects[i].spriteID);
                }
                var list = new List<SpriteNameFileIdPair>(order.Count);
                for (int i = 0; i < order.Count; i++) list.Add(pairs[order[i]]);
                nameIds.SetNameFileIdPairs(list);
            }
            dp.Apply();
            bool sliceCleared = ClearSliceOnImport(ti);
            ti.userData = UserDataFor(m.ContentKey);
            return sliceCleared;
        }

        /// <summary>
        /// "Slice on Import" makes the 2D Sprite package re-slice the texture after import and would replace the
        /// manifest rects. The flag lives in the importer's sprite custom metadata (the provider API is internal),
        /// so it is removed through the serialized importer. Returns false when the layout is unknown.
        /// </summary>
        public static bool ClearSliceOnImport(TextureImporter ti)
        {
            var so = new SerializedObject(ti);
            var entries = so.FindProperty("m_SpriteSheet.m_SpriteCustomMetadata.m_Entries");
            if (entries == null || !entries.isArray) return false;
            bool cleared = false;
            for (int i = entries.arraySize - 1; i >= 0; i--)
            {
                var e = entries.GetArrayElementAtIndex(i);
                var key = e.FindPropertyRelative("m_Key");
                var val = e.FindPropertyRelative("m_Value");
                if (key == null || key.stringValue != SliceOnImportKey) continue;
                if (val != null && bool.TryParse(val.stringValue, out bool on) && !on) continue;
                entries.DeleteArrayElementAtIndex(i);
                cleared = true;
            }
            if (cleared) so.ApplyModifiedPropertiesWithoutUndo();
            return cleared;
        }
    }
}
