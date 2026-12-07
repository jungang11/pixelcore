using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor
{
    public sealed class PxaTextureInfo
    {
        public string File;
        public int Width, Height;
        public float Ppu;          // 0 = not given
        public string Sha256;      // PNG file bytes, 64 hex
        public string Alpha;       // "binary" | "soft"
        public string Filter;
    }

    public sealed class PxaSpriteInfo
    {
        public string Name;
        public string Id;          // 32 hex = Unity spriteID
        public int X, Y, W, H;     // top-left origin (05 §5.1)
        public double PivotX, PivotY;   // edge coordinates in the cell, top-left origin
    }

    public sealed class PxaFrameInfo
    {
        public string Sprite;
        public int Dur;
    }

    public sealed class PxaAnimInfo
    {
        public string Name, Clip, View, Facing;
        public float Fps;
        public bool Loop;
        public PxaFrameInfo[] Frames;

        /// <summary>Total length in frame units (sum of dur).</summary>
        public int TotalDur
        {
            get { int t = 0; for (int i = 0; i < Frames.Length; i++) t += Frames[i].Dur; return t; }
        }
    }

    /// <summary>
    /// A parsed <c>&lt;id&gt;.pxa.json</c> (05 §5, schema 1). <see cref="Errors"/> = the manifest cannot be applied
    /// (the importer keeps the previous sprites); <see cref="Notes"/> = applied, but the user should know.
    /// </summary>
    public sealed class PxaManifest
    {
        public const string Suffix = ".pxa.json";
        public const string Format = "pxa-sheet";
        public const int SupportedSchema = 1;
        public const int MaxTextureSize = 16384;

        public object Root;
        public int Schema;
        public string AssetId, AssetType, Lighting, Integrity;
        public PxaTextureInfo Texture;
        public PxaSpriteInfo[] Sprites = Array.Empty<PxaSpriteInfo>();
        public PxaAnimInfo[] Animations = Array.Empty<PxaAnimInfo>();

        /// <summary>jsonHash of the manifest without <c>integrity</c>; equals <see cref="Integrity"/> when untouched.</summary>
        public string ContentKey;
        public bool IntegrityOk;
        public readonly List<string> Errors = new List<string>();
        public readonly List<string> Notes = new List<string>();

        public bool Ok => Errors.Count == 0;

        public static string ManifestPathFor(string pngPath)
        {
            int dot = pngPath.LastIndexOf('.');
            return (dot > pngPath.LastIndexOf('/') ? pngPath.Substring(0, dot) : pngPath) + Suffix;
        }

        public static string PngPathFor(string manifestPath) =>
            manifestPath.Substring(0, manifestPath.Length - Suffix.Length) + ".png";

        public static bool IsManifestPath(string p) => p.EndsWith(Suffix, StringComparison.OrdinalIgnoreCase);
        public static bool IsPngPath(string p) => p.EndsWith(".png", StringComparison.OrdinalIgnoreCase);

        /// <summary>Reads and parses a manifest file. Never throws: problems end up in <see cref="Errors"/>.</summary>
        public static PxaManifest Load(string manifestPath)
        {
            string text;
            try { text = System.IO.File.ReadAllText(manifestPath); }
            catch (Exception e)
            {
                var m = new PxaManifest();
                m.Errors.Add("cannot read the manifest: " + e.Message);
                return m;
            }
            return Parse(text);
        }

        public static PxaManifest Parse(string json)
        {
            var m = new PxaManifest();
            try { m.Root = PxaJson.Parse(json); }
            catch (PxaJsonException e) { m.Errors.Add("not valid JSON: " + e.Message); return m; }
            var root = m.Root as Dictionary<string, object>;
            if (root == null) { m.Errors.Add("the manifest is not a JSON object"); return m; }
            try { m.Read(root); }
            catch (PxaJsonException e) { m.Errors.Add(e.Message); }
            return m;
        }

        public bool PngMatches(string pngSha256Hex) =>
            Texture != null && string.Equals(Texture.Sha256, pngSha256Hex, StringComparison.OrdinalIgnoreCase);

        public static string FileSha256(string path) => PxaJson.Sha256Hex(System.IO.File.ReadAllBytes(path));

        // ---- per import cycle cache: preprocess and postprocess read the same files (cleared on the next editor tick)

        static readonly Dictionary<string, (long ticks, long len, PxaManifest m)> s_Manifests = new Dictionary<string, (long, long, PxaManifest)>();
        static readonly Dictionary<string, (long ticks, long len, string sha)> s_Shas = new Dictionary<string, (long, long, string)>();
        static bool s_ClearScheduled;

        /// <summary><see cref="Load"/>, cached while the file's time stamp and size stay the same.</summary>
        public static PxaManifest LoadCached(string manifestPath)
        {
            var fi = new FileInfo(manifestPath);
            if (!fi.Exists) return Load(manifestPath);
            long t = fi.LastWriteTimeUtc.Ticks, l = fi.Length;
            if (s_Manifests.TryGetValue(manifestPath, out var c) && c.ticks == t && c.len == l) return c.m;
            var m = Load(manifestPath);
            s_Manifests[manifestPath] = (t, l, m);
            ScheduleClear();
            return m;
        }

        /// <summary><see cref="FileSha256"/>, cached the same way.</summary>
        public static string FileSha256Cached(string path)
        {
            var fi = new FileInfo(path);
            long t = fi.LastWriteTimeUtc.Ticks, l = fi.Length;
            if (s_Shas.TryGetValue(path, out var c) && c.ticks == t && c.len == l) return c.sha;
            var sha = FileSha256(path);
            s_Shas[path] = (t, l, sha);
            ScheduleClear();
            return sha;
        }

        static void ScheduleClear()
        {
            if (s_ClearScheduled) return;
            s_ClearScheduled = true;
            UnityEditor.EditorApplication.delayCall += ClearCache;
        }

        internal static void ClearCache()
        {
            s_Manifests.Clear();
            s_Shas.Clear();
            s_ClearScheduled = false;
        }

        public static int NextPow2(int v)
        {
            int p = 32;
            while (p < v && p < MaxTextureSize) p <<= 1;
            return p;
        }

        // ---- reading -------------------------------------------------------------------------------------------

        void Read(Dictionary<string, object> root)
        {
            var copy = new Dictionary<string, object>(root);
            copy.Remove("integrity");
            ContentKey = PxaJson.Hash(copy);
            Integrity = Opt<string>(root, "integrity", "integrity");
            IntegrityOk = Integrity != null && Integrity == ContentKey;

            var format = Opt<string>(root, "format", "format");
            if (format != Format) { Errors.Add($"format is \"{format}\", expected \"{Format}\""); return; }
            Schema = Int(Req(root, "schema", "schema"), "schema");
            if (Schema != SupportedSchema)
            {
                Errors.Add($"schema {Schema} is not supported by this package (supports {SupportedSchema}); update the package or the CLI");
                return;
            }

            var asset = Obj(Req(root, "asset", "asset"), "asset");
            AssetId = Str(Req(asset, "id", "asset.id"), "asset.id");
            AssetType = Opt<string>(asset, "type", "asset.type");
            Lighting = Opt<string>(root, "lighting", "lighting");

            var tex = Obj(Req(root, "texture", "texture"), "texture");
            Texture = new PxaTextureInfo
            {
                File = Opt<string>(tex, "file", "texture.file"),
                Width = Int(Req(tex, "width", "texture.width"), "texture.width"),
                Height = Int(Req(tex, "height", "texture.height"), "texture.height"),
                Sha256 = Str(Req(tex, "sha256", "texture.sha256"), "texture.sha256"),
                Alpha = Opt<string>(tex, "alpha", "texture.alpha"),
                Filter = Opt<string>(tex, "filter", "texture.filter"),
            };
            if (tex.TryGetValue("ppu", out var ppu) && ppu != null) Texture.Ppu = (float)Num(ppu, "texture.ppu");
            if (Texture.Width < 1 || Texture.Height < 1 || Texture.Width > MaxTextureSize || Texture.Height > MaxTextureSize)
                Errors.Add($"texture size {Texture.Width}x{Texture.Height} is outside 1..{MaxTextureSize}");
            if (!IsHex(Texture.Sha256, 64)) Errors.Add("texture.sha256 is not 64 hex digits");
            if (Texture.Ppu < 0) Errors.Add("texture.ppu must be positive");
            if (Texture.Alpha != null && Texture.Alpha != "binary" && Texture.Alpha != "soft")
                Notes.Add($"texture.alpha \"{Texture.Alpha}\" is unknown; imported as \"soft\"");

            ReadSprites(Arr(Req(root, "sprites", "sprites"), "sprites"));
            if (root.TryGetValue("animations", out var anims) && anims != null) ReadAnimations(Arr(anims, "animations"));
        }

        void ReadSprites(List<object> list)
        {
            if (list.Count == 0) { Errors.Add("sprites is empty"); return; }
            Sprites = new PxaSpriteInfo[list.Count];
            var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var internalIds = new Dictionary<int, string>();
            for (int i = 0; i < list.Count; i++)
            {
                string at = $"sprites[{i}]";
                var o = Obj(list[i], at);
                var rect = Arr(Req(o, "rect", at + ".rect"), at + ".rect");
                var pivot = Arr(Req(o, "pivot", at + ".pivot"), at + ".pivot");
                if (rect.Count != 4) throw new PxaJsonException(at + ".rect must have 4 numbers");
                if (pivot.Count != 2) throw new PxaJsonException(at + ".pivot must have 2 numbers");
                var s = new PxaSpriteInfo
                {
                    Name = Str(Req(o, "name", at + ".name"), at + ".name"),
                    Id = Str(Req(o, "id", at + ".id"), at + ".id"),
                    X = Int(rect[0], at + ".rect[0]"), Y = Int(rect[1], at + ".rect[1]"),
                    W = Int(rect[2], at + ".rect[2]"), H = Int(rect[3], at + ".rect[3]"),
                    PivotX = Num(pivot[0], at + ".pivot[0]"), PivotY = Num(pivot[1], at + ".pivot[1]"),
                };
                Sprites[i] = s;
                if (s.Name.Length == 0) Errors.Add(at + ".name is empty");
                else if (!names.Add(s.Name)) Errors.Add($"{at}: sprite name \"{s.Name}\" is used twice (case-insensitive)");
                if (!IsSpriteId(s.Id)) { Errors.Add($"{at}.id \"{s.Id}\" is not 32 lowercase hex digits (and not all zero)"); continue; }
                if (s.W < 1 || s.H < 1 || s.X < 0 || s.Y < 0 || s.X + s.W > Texture.Width || s.Y + s.H > Texture.Height)
                    Errors.Add($"{at}: rect [{s.X}, {s.Y}, {s.W}, {s.H}] is outside the {Texture.Width}x{Texture.Height} texture");
                if (s.PivotX < 0 || s.PivotX > s.W || s.PivotY < 0 || s.PivotY > s.H)
                    Errors.Add($"{at}: pivot [{s.PivotX}, {s.PivotY}] is outside the {s.W}x{s.H} cell");
                // Unity internalID (= the reference fileID) is the 32-bit hash of the spriteID (S1 §4).
                int iid = new UnityEditor.GUID(s.Id).GetHashCode();
                if (internalIds.TryGetValue(iid, out var other))
                    Errors.Add($"sprites \"{other}\" and \"{s.Name}\" map to the same Unity fileID {iid}; rename one of them");
                else internalIds[iid] = s.Name;
            }
        }

        void ReadAnimations(List<object> list)
        {
            Animations = new PxaAnimInfo[list.Count];
            var clips = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var spriteNames = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 0; i < Sprites.Length; i++) if (Sprites[i] != null) spriteNames.Add(Sprites[i].Name);
            for (int i = 0; i < list.Count; i++)
            {
                string at = $"animations[{i}]";
                var o = Obj(list[i], at);
                var a = new PxaAnimInfo
                {
                    Name = Str(Req(o, "name", at + ".name"), at + ".name"),
                    View = Opt<string>(o, "view", at + ".view"),
                    Facing = Opt<string>(o, "facing", at + ".facing"),
                    Fps = (float)Num(Req(o, "fps", at + ".fps"), at + ".fps"),
                    Loop = o.TryGetValue("loop", out var lp) && lp is bool lb && lb,
                };
                a.Clip = Opt<string>(o, "clip", at + ".clip") ?? a.Name;
                var frames = Arr(Req(o, "frames", at + ".frames"), at + ".frames");
                a.Frames = new PxaFrameInfo[frames.Count];
                for (int f = 0; f < frames.Count; f++)
                {
                    string fat = $"{at}.frames[{f}]";
                    var fo = Obj(frames[f], fat);
                    var fr = new PxaFrameInfo
                    {
                        Sprite = Str(Req(fo, "sprite", fat + ".sprite"), fat + ".sprite"),
                        Dur = fo.TryGetValue("dur", out var d) && d != null ? Int(d, fat + ".dur") : 1,
                    };
                    if (fr.Dur < 1) Errors.Add(fat + ".dur must be 1 or more");
                    if (!spriteNames.Contains(fr.Sprite)) Errors.Add($"{fat}: sprite \"{fr.Sprite}\" is not in sprites");
                    a.Frames[f] = fr;
                }
                Animations[i] = a;
                if (a.Clip.Length == 0 || a.Clip.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || a.Clip.Contains("."))
                    Errors.Add($"{at}.clip \"{a.Clip}\" is not a valid clip name");
                else if (!clips.Add(a.Clip)) Errors.Add($"{at}: clip \"{a.Clip}\" is used twice");
                if (!(a.Fps > 0) || float.IsInfinity(a.Fps)) Errors.Add(at + ".fps must be positive");
                if (a.Frames.Length == 0) Errors.Add(at + ".frames is empty");
            }
        }

        // ---- typed access helpers --------------------------------------------------------------------------------

        static object Req(Dictionary<string, object> o, string key, string at)
        {
            if (!o.TryGetValue(key, out var v) || v == null) throw new PxaJsonException(at + " is missing");
            return v;
        }

        static T Opt<T>(Dictionary<string, object> o, string key, string at) where T : class
        {
            if (!o.TryGetValue(key, out var v) || v == null) return null;
            return v as T ?? throw new PxaJsonException($"{at} has the wrong type");
        }

        static Dictionary<string, object> Obj(object v, string at) =>
            v as Dictionary<string, object> ?? throw new PxaJsonException(at + " must be an object");

        static List<object> Arr(object v, string at) => v as List<object> ?? throw new PxaJsonException(at + " must be an array");

        static string Str(object v, string at) => v as string ?? throw new PxaJsonException(at + " must be a string");

        static double Num(object v, string at)
        {
            if (v is double d && !double.IsNaN(d) && !double.IsInfinity(d)) return d;
            throw new PxaJsonException(at + " must be a number");
        }

        static int Int(object v, string at)
        {
            double d = Num(v, at);
            if (d != Math.Floor(d) || d < int.MinValue || d > int.MaxValue) throw new PxaJsonException(at + " must be an integer");
            return (int)d;
        }

        /// <summary>The CLI writes md5 hex: 32 lowercase hex digits. All zero is Unity's empty GUID.</summary>
        public static bool IsSpriteId(string s)
        {
            if (s == null || s.Length != 32) return false;
            bool nonZero = false;
            for (int i = 0; i < 32; i++)
            {
                char c = s[i];
                if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
                if (c != '0') nonZero = true;
            }
            return nonZero;
        }

        static bool IsHex(string s, int len)
        {
            if (s == null || s.Length != len) return false;
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) return false;
            }
            return true;
        }
    }

    /// <summary>Contract 05 §5.3: manifest pixels (top-left origin, edge pivot) → Unity sprite rect and pivot.</summary>
    public static class PxaCoordinates
    {
        /// <summary>x' = x, y' = texH − y − h.</summary>
        public static Rect ToUnityRect(int x, int y, int w, int h, int texHeight) => new Rect(x, texHeight - y - h, w, h);

        /// <summary>px = pivot.x / w, py = (h − pivot.y) / h (normalised, bottom-left origin).</summary>
        public static Vector2 ToUnityPivot(double pivotX, double pivotY, int w, int h) =>
            new Vector2((float)(pivotX / w), (float)((h - pivotY) / h));
    }
}
