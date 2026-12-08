using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    static class PxaMenu
    {
        internal const string UnlitMaterialPath = "Packages/com.unity.render-pipelines.universal/Runtime/Materials/Sprite-Unlit-Default.mat";

        /// <summary>Every PNG under Assets/ that has a sibling .pxa.json.</summary>
        public static List<string> FindSheets()
        {
            var list = new List<string>();
            foreach (var guid in AssetDatabase.FindAssets("t:Texture2D", new[] { "Assets" }))
            {
                var p = AssetDatabase.GUIDToAssetPath(guid);
                if (PxaManifest.IsPngPath(p) && File.Exists(PxaManifest.ManifestPathFor(p))) list.Add(p);
            }
            return list;
        }

        [MenuItem("Assets/PXA/Reimport PXA Sheets")]
        public static void ReimportAll()
        {
            var sheets = FindSheets();
            AssetDatabase.StartAssetEditing();
            try { foreach (var p in sheets) AssetDatabase.ImportAsset(p, ImportAssetOptions.ForceUpdate); }
            finally { AssetDatabase.StopAssetEditing(); }
            Debug.Log($"[PXA] reimported {sheets.Count} sheet(s)");
        }

        [MenuItem("GameObject/PXA/Use Unlit Sprite Material", false, 30)]
        static void UseUnlit()
        {
            var mat = AssetDatabase.LoadAssetAtPath<Material>(UnlitMaterialPath);
            if (mat == null)
            {
                Debug.LogWarning("[PXA] Sprite-Unlit-Default was not found (URP is not installed?). Nothing changed.");
                return;
            }
            int n = 0;
            foreach (var go in Selection.gameObjects)
                foreach (var sr in go.GetComponentsInChildren<SpriteRenderer>(true))
                {
                    if (sr.sharedMaterial == mat) continue;
                    // PXA's additive materials (glow, added-light fx) are not shading: keep them
                    if (sr.sharedMaterial != null && sr.sharedMaterial.shader != null && sr.sharedMaterial.shader.name == "PXA/Sprite Glow") continue;
                    Undo.RecordObject(sr, "Use Unlit Sprite Material");
                    sr.sharedMaterial = mat;
                    n++;
                }
            Debug.Log($"[PXA] Sprite-Unlit-Default set on {n} SpriteRenderer(s)");
        }

        [MenuItem("GameObject/PXA/Use Unlit Sprite Material", true)]
        static bool UseUnlitValidate()
        {
            foreach (var go in Selection.gameObjects)
                if (go.GetComponentInChildren<SpriteRenderer>(true) != null) return true;
            return false;
        }
    }
}
