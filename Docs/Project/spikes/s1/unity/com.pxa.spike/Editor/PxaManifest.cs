using System;
using System.IO;
using System.Security.Cryptography;
using UnityEngine;

namespace Pxa.Spike
{
    [Serializable] public class PxaTexture { public string file; public int width; public int height; public int ppu; public string sha256; }
    [Serializable] public class PxaAssetInfo { public string id; }
    [Serializable] public class PxaSprite { public string name; public string id; public int[] rect; public int[] pivot; }
    [Serializable] public class PxaFrame { public string sprite; public int dur = 1; }
    [Serializable] public class PxaAnim { public string name; public float fps; public bool loop; public PxaFrame[] frames; }

    [Serializable]
    public class PxaManifest
    {
        public string format;
        public int schema;
        public PxaAssetInfo asset;
        public PxaTexture texture;
        public PxaSprite[] sprites;
        public PxaAnim[] animations;

        public const string Suffix = ".pxa.json";

        // Sibling manifest by file name: Assets/X/hero.png -> Assets/X/hero.pxa.json
        public static string PathFor(string pngPath) =>
            Path.ChangeExtension(pngPath, null).Replace('\\', '/') + Suffix;

        public static PxaManifest TryLoad(string pngPath, out string manifestPath)
        {
            manifestPath = PathFor(pngPath);
            if (!File.Exists(manifestPath)) return null;
            try
            {
                var m = JsonUtility.FromJson<PxaManifest>(File.ReadAllText(manifestPath));
                return m != null && m.format == "pxa-sheet" ? m : null;
            }
            catch (Exception e)
            {
                Debug.LogWarning($"[PXA] manifest parse failed: {manifestPath}: {e.Message}");
                return null;
            }
        }

        public static string Sha256File(string path)
        {
            using var s = SHA256.Create();
            var h = s.ComputeHash(File.ReadAllBytes(path));
            return BitConverter.ToString(h).Replace("-", "").ToLowerInvariant();
        }

        // Stale guard: PNG bytes on disk must match what the manifest describes.
        public bool MatchesPng(string pngPath) =>
            texture != null && string.Equals(texture.sha256, Sha256File(pngPath), StringComparison.OrdinalIgnoreCase);
    }
}
