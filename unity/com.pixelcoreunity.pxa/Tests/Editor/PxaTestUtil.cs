using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    /// <summary>
    /// Fixture: Tests/Editor/Fixtures~/hero.{png,pxa.json} = `pxa build hero` of examples/sd-hero (pxa 0.1.0,
    /// pixelcore 0.2.0). Regenerate: copy examples/sd-hero to a temp folder, `pxa init`, `pxa build hero`, copy
    /// build/out/hero/* here. The "~" suffix keeps Unity from importing the folder.
    /// </summary>
    static class PxaTestUtil
    {
        public static string FixturePath(string file)
        {
            var info = UnityEditor.PackageManager.PackageInfo.FindForAssembly(typeof(PxaManifest).Assembly);
            return Path.Combine(info.resolvedPath, "Tests", "Editor", "Fixtures~", file);
        }

        public static Dictionary<string, object> LoadTree(string manifestPath) =>
            (Dictionary<string, object>)PxaJson.Parse(File.ReadAllText(manifestPath));

        public static List<Dictionary<string, object>> Sprites(Dictionary<string, object> tree)
        {
            var list = new List<Dictionary<string, object>>();
            foreach (var o in (List<object>)tree["sprites"]) list.Add((Dictionary<string, object>)o);
            return list;
        }

        public static Dictionary<string, object> Anim(Dictionary<string, object> tree, string clip)
        {
            foreach (var o in (List<object>)tree["animations"])
            {
                var a = (Dictionary<string, object>)o;
                if ((string)a["clip"] == clip) return a;
            }
            throw new KeyNotFoundException(clip);
        }

        /// <summary>Writes the manifest as the CLI would (fresh integrity), compact formatting.</summary>
        public static void WriteManifest(string path, Dictionary<string, object> tree, bool keepIntegrity = false)
        {
            if (!keepIntegrity)
            {
                tree.Remove("integrity");
                tree["integrity"] = PxaJson.Hash(tree);
            }
            File.WriteAllText(path, PxaJson.Compact(tree), new UTF8Encoding(false));
        }

        public static void SetPngSha(Dictionary<string, object> tree, string pngPath) =>
            ((Dictionary<string, object>)tree["texture"])["sha256"] = PxaManifest.FileSha256(pngPath);

        /// <summary>Recolours every opaque pixel of one Unity-space rect (bottom-left origin) and rewrites the PNG.</summary>
        public static void RecolourPng(string pngPath, RectInt r, Color32 c)
        {
            var t = new Texture2D(2, 2, TextureFormat.RGBA32, false);
            try
            {
                t.LoadImage(File.ReadAllBytes(pngPath));
                for (int y = r.yMin; y < r.yMax; y++)
                for (int x = r.xMin; x < r.xMax; x++)
                    if (t.GetPixel(x, y).a > 0) t.SetPixel(x, y, c);
                t.Apply();
                File.WriteAllBytes(pngPath, t.EncodeToPNG());
            }
            finally { Object.DestroyImmediate(t); }
        }

        public static Texture2D ReadPng(string pngPath)
        {
            var t = new Texture2D(2, 2, TextureFormat.RGBA32, false);
            t.LoadImage(File.ReadAllBytes(pngPath));
            return t;
        }

        public static Dictionary<string, Sprite> LoadSprites(string png)
        {
            var d = new Dictionary<string, Sprite>();
            foreach (var o in AssetDatabase.LoadAllAssetsAtPath(png)) if (o is Sprite s) d[s.name] = s;
            return d;
        }

        public static Dictionary<string, long> FileIds(string png)
        {
            var d = new Dictionary<string, long>();
            foreach (var kv in LoadSprites(png))
            {
                Assert(AssetDatabase.TryGetGUIDAndLocalFileIdentifier(kv.Value, out string _, out long id), kv.Key);
                d[kv.Key] = id;
            }
            return d;
        }

        public static string SpriteId(string assetId, string spriteName)
        {
            using (var md5 = MD5.Create())
                return PxaJson.Hex(md5.ComputeHash(Encoding.UTF8.GetBytes("pxa/" + assetId + "/" + spriteName)));
        }

        static void Assert(bool ok, string what)
        {
            if (!ok) throw new System.InvalidOperationException("no local file id for " + what);
        }
    }
}
