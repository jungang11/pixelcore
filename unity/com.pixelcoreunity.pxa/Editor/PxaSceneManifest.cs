using System;
using System.Collections.Generic;
using System.IO;

namespace PixelcoreUnity.Pxa.Editor
{
    public sealed class PxaSceneTexture
    {
        public string File;
        public int Width, Height;
        public string Sha256;
        public string NormalFile, NormalSha256;
        public PxaSpriteInfo[] Sprites;
        /// <summary>jsonHash of this texture entry plus the scene ppu: the key the importer records in userData.</summary>
        public string Key;
    }

    public sealed class PxaSceneRun
    {
        public int Cell, Dur, X, Y;   // cell -1 = hidden; X, Y = top-left px of the cell in the scene
    }

    public sealed class PxaSceneLayer
    {
        public string Id, Kind, Texture, Sprite, Blend, Follows;
        public int Order, X, Y, W, H;            // static: position and size; animated: cell size
        public float ParallaxX, ParallaxY;
        public double DepthLo, DepthHi;
        public string[] Cells;                    // animated
        public PxaSceneRun[] Frames;              // animated
        public bool Animated => Cells != null;
    }

    /// <summary>Glow of a scene (D-28): the emissive px of one static element, all or those of one light.</summary>
    public sealed class PxaSceneGlow
    {
        public string Id, Of, Light, Texture, Sprite;   // Light null = emitters of no light
        public int Order, X, Y, W, H;
    }

    public sealed class PxaSceneLightRun
    {
        public int Dur;
        public bool On;
        public float Intensity, X, Y;
    }

    /// <summary>A light of a scene (D-28): where the page lit it, its band, colour, intensity, reach.</summary>
    public sealed class PxaSceneLightInfo
    {
        public string Id, Kind, Layer, Srgb;   // Layer null = the play plane
        public float X, Y, ParallaxX = 1, ParallaxY = 1, Intensity, Radius;
        public float Aspect = 1;                 // pool height / width (radius is the half width)
        public float[] Linear;
        public bool Soft, Important;
        public string[] Glow = Array.Empty<string>();
        public PxaSceneLightRun[] Runs;          // null = the same on every frame
        public bool Animated => Runs != null;
    }

    /// <summary>
    /// A parsed scene manifest <c>&lt;id&gt;.pxa.json</c> with format "pxa-scene" (05 §13.3). Textures are
    /// <c>&lt;id&gt;__&lt;element&gt;.png</c> next to it. <see cref="Errors"/> = cannot be applied.
    /// </summary>
    public sealed class PxaSceneManifest
    {
        public const string Format = "pxa-scene";
        public const string Separator = "__";

        public string AssetId, Integrity, ContentKey, Lighting;
        public bool IntegrityOk;
        public int Width, Height, Frames, Fps;
        public float Ppu, Seconds;
        public PxaSceneTexture[] Textures = Array.Empty<PxaSceneTexture>();
        public PxaSceneLayer[] Layers = Array.Empty<PxaSceneLayer>();
        /// <summary>Scene lights (D-28): null = the manifest has none (lights off for this scene).</summary>
        public PxaSceneLightInfo[] Lights;
        public PxaSceneGlow[] Glow = Array.Empty<PxaSceneGlow>();
        public string Halo;
        public readonly List<string> Errors = new List<string>();
        public readonly List<string> Notes = new List<string>();
        public bool Ok => Errors.Count == 0;

        /// <summary>The scene manifest a texture would belong to: <c>dir/&lt;id&gt;__x.png</c> → <c>dir/&lt;id&gt;.pxa.json</c>, else null.</summary>
        public static string ManifestPathForTexture(string pngPath)
        {
            if (!PxaManifest.IsPngPath(pngPath)) return null;
            int slash = pngPath.LastIndexOf('/');
            string name = pngPath.Substring(slash + 1);
            int sep = name.IndexOf(Separator, StringComparison.Ordinal);
            if (sep < 1) return null;
            return pngPath.Substring(0, slash + 1) + name.Substring(0, sep) + PxaManifest.Suffix;
        }

        /// <summary>True when the file at the path is a manifest with format "pxa-scene" (cheap check, no full parse).</summary>
        public static bool IsSceneManifest(string manifestPath)
        {
            if (manifestPath == null || !PxaManifest.IsManifestPath(manifestPath) || !System.IO.File.Exists(manifestPath)) return false;
            try
            {
                string t = System.IO.File.ReadAllText(manifestPath);
                return t.Contains("\"" + Format + "\"") && LoadCached(manifestPath).IsScene;
            }
            catch (Exception) { return false; }   // IO, or anything else: never throw into an import callback
        }

        /// <summary>The file says format "pxa-scene" (it may still have <see cref="Errors"/>).</summary>
        public bool IsScene { get; private set; }

        public PxaSceneTexture TextureFor(string fileName)
        {
            foreach (var t in Textures) if (string.Equals(t.File, fileName, StringComparison.OrdinalIgnoreCase)) return t;
            return null;
        }

        /// <summary>The synthetic sheet manifest one texture is imported with (PxaTextureImport.Apply).</summary>
        public PxaManifest SheetFor(PxaSceneTexture t)
        {
            var m = new PxaManifest
            {
                AssetId = AssetId, AssetType = "scene", Lighting = Lighting, Schema = PxaManifest.SupportedSchema,
                Texture = new PxaTextureInfo { File = t.File, Width = t.Width, Height = t.Height, Ppu = Ppu, Sha256 = t.Sha256, Alpha = "binary", Filter = "point" },
                Sprites = t.Sprites,
                ContentKey = t.Key,
                IntegrityOk = IntegrityOk,
            };
            return m;
        }

        public static PxaSceneManifest Load(string path)
        {
            string text;
            try { text = System.IO.File.ReadAllText(path); }
            catch (Exception e) { var m = new PxaSceneManifest(); m.Errors.Add("cannot read the manifest: " + e.Message); return m; }
            return Parse(text);
        }

        static readonly Dictionary<string, (long ticks, long len, PxaSceneManifest m)> s_Cache = new Dictionary<string, (long, long, PxaSceneManifest)>();

        public static PxaSceneManifest LoadCached(string path)
        {
            var fi = new FileInfo(path);
            if (!fi.Exists) return Load(path);
            long t = fi.LastWriteTimeUtc.Ticks, l = fi.Length;
            if (s_Cache.TryGetValue(path, out var c) && c.ticks == t && c.len == l) return c.m;
            var m = Load(path);
            s_Cache[path] = (t, l, m);
            return m;
        }

        internal static void ClearCache() => s_Cache.Clear();

        public static PxaSceneManifest Parse(string json)
        {
            var m = new PxaSceneManifest();
            object root;
            try { root = PxaJson.Parse(json); }
            catch (PxaJsonException e) { m.Errors.Add("not valid JSON: " + e.Message); return m; }
            if (!(root is Dictionary<string, object> o)) { m.Errors.Add("the manifest is not a JSON object"); return m; }
            try { m.Read(o); }
            catch (PxaJsonException e) { m.Errors.Add(e.Message); }
            catch (Exception e) { m.Errors.Add("unreadable manifest: " + e.Message); }   // never throw into an import callback
            return m;
        }

        void Read(Dictionary<string, object> root)
        {
            var copy = new Dictionary<string, object>(root);
            copy.Remove("integrity");
            ContentKey = PxaJson.Hash(copy);
            Integrity = root.TryGetValue("integrity", out var ig) ? ig as string : null;
            IntegrityOk = Integrity != null && Integrity == ContentKey;
            var format = root.TryGetValue("format", out var f) ? f as string : null;
            if (format != Format) { Errors.Add($"format is \"{format}\", expected \"{Format}\""); return; }
            IsScene = true;
            int schema = Int(Req(root, "schema"), "schema");
            if (schema != PxaManifest.SupportedSchema) { Errors.Add($"schema {schema} is not supported by this package (supports {PxaManifest.SupportedSchema})"); return; }
            var asset = Obj(Req(root, "asset"), "asset");
            AssetId = Str(Req(asset, "id"), "asset.id");
            Lighting = root.TryGetValue("lighting", out var li) ? li as string : null;
            var size = Arr(Req(root, "size"), "size", 2);
            if (size.Count != 2) throw new PxaJsonException("size must have 2 numbers");
            Width = Int(size[0], "size[0]"); Height = Int(size[1], "size[1]");
            Ppu = (float)Num(Req(root, "ppu"), "ppu");
            if (!(Ppu > 0)) Errors.Add("ppu must be positive");
            var loop = Obj(Req(root, "loop"), "loop");
            Seconds = (float)Num(Req(loop, "seconds"), "loop.seconds");
            Fps = Int(Req(loop, "fps"), "loop.fps");
            Frames = Int(Req(loop, "frames"), "loop.frames");
            if (Fps < 1 || Frames < 1) Errors.Add("loop.fps and loop.frames must be 1 or more");

            var texList = Arr(Req(root, "textures"), "textures");
            Textures = new PxaSceneTexture[texList.Count];
            var spriteNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var files = new Dictionary<string, PxaSceneTexture>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i < texList.Count; i++)
            {
                string at = $"textures[{i}]";
                var to = Obj(texList[i], at);
                var t = new PxaSceneTexture
                {
                    File = Str(Req(to, "file"), at + ".file"),
                    Width = Int(Req(to, "width"), at + ".width"),
                    Height = Int(Req(to, "height"), at + ".height"),
                    Sha256 = Str(Req(to, "sha256"), at + ".sha256"),
                };
                var key = new Dictionary<string, object>(to) { ["ppu"] = (double)Ppu };
                if (to.TryGetValue("normal", out var normal))
                {
                    var n = Obj(normal, at + ".normal");
                    t.NormalFile = Str(Req(n, "file"), at + ".normal.file");
                    t.NormalSha256 = Str(Req(n, "sha256"), at + ".normal.sha256");
                    if (t.NormalFile != Path.GetFileNameWithoutExtension(t.File) + PxaNormalMap.Suffix ||
                        t.NormalSha256.Length != 64 || !Array.TrueForAll(t.NormalSha256.ToCharArray(), Uri.IsHexDigit))
                        Errors.Add(at + ".normal has an invalid filename or SHA-256 hash");
                }
                t.Key = "scene:" + PxaJson.Hash(key);
                if (!t.File.StartsWith(AssetId + Separator, StringComparison.Ordinal) || !t.File.EndsWith(".png", StringComparison.Ordinal)
                    || t.File.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || t.File.Contains("/"))
                    Errors.Add($"{at}.file \"{t.File}\" is not {AssetId}__<element>.png");
                if (!files.ContainsKey(t.File)) files[t.File] = t; else Errors.Add($"{at}.file \"{t.File}\" is listed twice");
                if (t.Width < 1 || t.Height < 1 || t.Width > PxaManifest.MaxTextureSize || t.Height > PxaManifest.MaxTextureSize)
                    Errors.Add($"{at}: size {t.Width}x{t.Height} is outside 1..{PxaManifest.MaxTextureSize}");
                var sl = Arr(Req(to, "sprites"), at + ".sprites");
                if (sl.Count == 0) Errors.Add(at + ".sprites is empty");
                t.Sprites = new PxaSpriteInfo[sl.Count];
                for (int k = 0; k < sl.Count; k++)
                {
                    string sat = $"{at}.sprites[{k}]";
                    var so = Obj(sl[k], sat);
                    var rect = Arr(Req(so, "rect"), sat + ".rect", 4);
                    var pivot = Arr(Req(so, "pivot"), sat + ".pivot", 2);
                    if (rect.Count != 4 || pivot.Count != 2) throw new PxaJsonException(sat + ": rect needs 4 numbers, pivot 2");
                    var s = new PxaSpriteInfo
                    {
                        Name = Str(Req(so, "name"), sat + ".name"), Id = Str(Req(so, "id"), sat + ".id"),
                        X = Int(rect[0], sat), Y = Int(rect[1], sat), W = Int(rect[2], sat), H = Int(rect[3], sat),
                        PivotX = Num(pivot[0], sat), PivotY = Num(pivot[1], sat),
                    };
                    t.Sprites[k] = s;
                    if (!spriteNames.Add(s.Name)) Errors.Add($"{sat}: sprite name \"{s.Name}\" is used twice (case-insensitive)");
                    if (!PxaManifest.IsSpriteId(s.Id)) Errors.Add($"{sat}.id is not 32 lowercase hex digits");
                    if (s.W < 1 || s.H < 1 || s.X < 0 || s.Y < 0 || s.X + s.W > t.Width || s.Y + s.H > t.Height) Errors.Add($"{sat}: rect outside {t.File}");
                }
                Textures[i] = t;
            }

            var layerList = Arr(Req(root, "layers"), "layers");
            Layers = new PxaSceneLayer[layerList.Count];
            var ids = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 0; i < layerList.Count; i++)
            {
                string at = $"layers[{i}]";
                var lo = Obj(layerList[i], at);
                var par = Arr(Req(lo, "parallax"), at + ".parallax", 2);
                var dep = Arr(Req(lo, "depth"), at + ".depth", 2);
                var sz = Arr(Req(lo, "size"), at + ".size", 2);
                var L = new PxaSceneLayer
                {
                    Id = Str(Req(lo, "id"), at + ".id"), Kind = Str(Req(lo, "kind"), at + ".kind"), Texture = Str(Req(lo, "texture"), at + ".texture"),
                    Order = Int(Req(lo, "order"), at + ".order"), Blend = lo.TryGetValue("blend", out var b) ? b as string ?? "over" : "over",
                    ParallaxX = (float)Num(par[0], at), ParallaxY = (float)Num(par[1], at), DepthLo = Num(dep[0], at), DepthHi = Num(dep[1], at),
                    W = Int(sz[0], at + ".size"), H = Int(sz[1], at + ".size"),
                    Follows = lo.TryGetValue("follows", out var fo) ? fo as string : null,
                };
                if (!ids.Add(L.Id)) Errors.Add($"{at}: id \"{L.Id}\" is used twice");
                if (L.Id.Length == 0 || L.Id.Contains("/") || L.Id.Contains(Separator)) Errors.Add($"{at}.id \"{L.Id}\" is not an id");
                if (!files.TryGetValue(L.Texture, out var tex)) { Errors.Add($"{at}: texture {L.Texture} is not listed"); Layers[i] = L; continue; }
                var own = new HashSet<string>(StringComparer.Ordinal);
                foreach (var s in tex.Sprites) own.Add(s.Name);
                if (lo.TryGetValue("cells", out var cv) && cv != null)
                {
                    var cl = Arr(cv, at + ".cells");
                    L.Cells = new string[cl.Count];
                    for (int k = 0; k < cl.Count; k++)
                    {
                        L.Cells[k] = Str(cl[k], at + ".cells");
                        if (!own.Contains(L.Cells[k])) Errors.Add($"{at}: cell {L.Cells[k]} is not in {L.Texture}");
                    }
                    var fl = Arr(Req(lo, "frames"), at + ".frames");
                    L.Frames = new PxaSceneRun[fl.Count];
                    int sum = 0;
                    for (int k = 0; k < fl.Count; k++)
                    {
                        string fat = $"{at}.frames[{k}]";
                        var fr = Obj(fl[k], fat);
                        var xy = Arr(Req(fr, "at"), fat + ".at", 2);
                        var r = new PxaSceneRun { Cell = Int(Req(fr, "cell"), fat + ".cell"), Dur = Int(Req(fr, "dur"), fat + ".dur"), X = Int(xy[0], fat), Y = Int(xy[1], fat) };
                        if (r.Dur < 1 || r.Cell < -1 || r.Cell >= L.Cells.Length) Errors.Add($"{fat}: bad cell or dur");
                        sum += r.Dur;
                        L.Frames[k] = r;
                    }
                    if (sum != Frames) Errors.Add($"{at}: frame durations add up to {sum}, the loop has {Frames}");
                    if (L.Frames.Length == 0) Errors.Add($"{at}.frames is empty");
                }
                else
                {
                    L.Sprite = Str(Req(lo, "sprite"), at + ".sprite");
                    var xy = Arr(Req(lo, "at"), at + ".at", 2);
                    L.X = Int(xy[0], at + ".at"); L.Y = Int(xy[1], at + ".at");
                    if (!own.Contains(L.Sprite)) Errors.Add($"{at}: sprite {L.Sprite} is not in {L.Texture}");
                }
                if (L.Blend != "over" && L.Blend != "add" && L.Blend != "add-linear") Notes.Add($"{at}: blend \"{L.Blend}\" is unknown; drawn as \"over\"");
                Layers[i] = L;
            }
            Array.Sort(Layers, (a, c) => a.Order.CompareTo(c.Order));
            foreach (var t in Textures)
                if (t.NormalFile != null && (files.ContainsKey(t.NormalFile) ||
                    !Array.Exists(Layers, l => l.Texture == t.File && (l.Kind == "static" || l.Kind == "mover") && l.Blend == "over")))
                    Errors.Add(t.File + ": Duplicate normal map file or unsupported layer");
            ReadLights(root, files, ids);
        }

        void ReadLights(Dictionary<string, object> root, Dictionary<string, PxaSceneTexture> files, HashSet<string> layerIds)
        {
            if (!root.TryGetValue("lights", out var lv) || lv == null) return;
            Halo = root.TryGetValue("halo", out var h) ? h as string : null;
            var glowIds = new HashSet<string>(StringComparer.Ordinal);
            if (root.TryGetValue("glow", out var gv) && gv != null)
            {
                var gl = Arr(gv, "glow");
                Glow = new PxaSceneGlow[gl.Count];
                for (int i = 0; i < gl.Count; i++)
                {
                    string at = $"glow[{i}]";
                    var go = Obj(gl[i], at);
                    var xy = Arr(Req(go, "at"), at + ".at", 2);
                    var sz = Arr(Req(go, "size"), at + ".size", 2);
                    var g = new PxaSceneGlow
                    {
                        Id = Str(Req(go, "id"), at + ".id"), Of = Str(Req(go, "of"), at + ".of"), Light = go.TryGetValue("light", out var gli) ? gli as string : null,
                        Texture = Str(Req(go, "texture"), at + ".texture"), Sprite = Str(Req(go, "sprite"), at + ".sprite"), Order = Int(Req(go, "order"), at + ".order"),
                        X = Int(xy[0], at + ".at"), Y = Int(xy[1], at + ".at"), W = Int(sz[0], at + ".size"), H = Int(sz[1], at + ".size"),
                    };
                    if (!glowIds.Add(g.Id)) Errors.Add($"{at}: id \"{g.Id}\" is used twice");
                    if (g.Id.Length == 0 || g.Id.Contains("/")) Errors.Add($"{at}.id \"{g.Id}\" is not an id");
                    if (!layerIds.Contains(g.Of)) Errors.Add($"{at}: of \"{g.Of}\" is not a layer");
                    if (layerIds.Contains(g.Id)) Errors.Add($"{at}: id \"{g.Id}\" is also a layer id");
                    if (!files.TryGetValue(g.Texture, out var tex) || Array.FindIndex(tex.Sprites, s => s.Name == g.Sprite) < 0) Errors.Add($"{at}: sprite {g.Sprite} is not in {g.Texture}");
                    Glow[i] = g;
                }
            }
            var ll = Arr(lv, "lights");
            Lights = new PxaSceneLightInfo[ll.Count];
            var lightIds = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 0; i < ll.Count; i++)
            {
                string at = $"lights[{i}]";
                var lo = Obj(ll[i], at);
                var xy = Arr(Req(lo, "at"), at + ".at", 2);
                var col = Obj(Req(lo, "color"), at + ".color");
                var lin = Arr(Req(col, "linear"), at + ".color.linear", 3);
                var L = new PxaSceneLightInfo
                {
                    Id = Str(Req(lo, "id"), at + ".id"), Kind = Str(Req(lo, "kind"), at + ".kind"),
                    X = (float)Num(xy[0], at + ".at"), Y = (float)Num(xy[1], at + ".at"),
                    Layer = lo.TryGetValue("layer", out var la) ? la as string : null,
                    Linear = new[] { (float)Num(lin[0], at), (float)Num(lin[1], at), (float)Num(lin[2], at) },
                    Srgb = col.TryGetValue("srgb", out var sr) ? sr as string : null,
                    Intensity = (float)Num(Req(lo, "intensity"), at + ".intensity"), Radius = (float)Num(Req(lo, "radius"), at + ".radius"),
                    Soft = lo.TryGetValue("soft", out var so) && so is bool sb && sb, Important = lo.TryGetValue("important", out var im) && im is bool ib && ib,
                };
                if (lo.TryGetValue("aspect", out var av) && av != null) L.Aspect = Math.Min(8f, Math.Max(0.125f, (float)Num(av, at + ".aspect")));
                if (lo.TryGetValue("parallax", out var pv) && pv != null) { var p = Arr(pv, at + ".parallax", 2); L.ParallaxX = (float)Num(p[0], at); L.ParallaxY = (float)Num(p[1], at); }
                if (lo.TryGetValue("glow", out var lg) && lg != null)
                {
                    var a = Arr(lg, at + ".glow");
                    L.Glow = new string[a.Count];
                    for (int k = 0; k < a.Count; k++) { L.Glow[k] = Str(a[k], at + ".glow"); if (!glowIds.Contains(L.Glow[k])) Errors.Add($"{at}: glow {L.Glow[k]} is not listed"); }
                }
                if (lo.TryGetValue("frames", out var fv) && fv != null)
                {
                    var fl = Arr(fv, at + ".frames");
                    L.Runs = new PxaSceneLightRun[fl.Count];
                    int sum = 0;
                    for (int k = 0; k < fl.Count; k++)
                    {
                        string fat = $"{at}.frames[{k}]";
                        var fo = Obj(fl[k], fat);
                        var r = new PxaSceneLightRun { Dur = Int(Req(fo, "dur"), fat + ".dur"), On = fo.TryGetValue("on", out var on) && on is bool ob && ob };
                        if (r.On)
                        {
                            r.Intensity = (float)Num(Req(fo, "intensity"), fat + ".intensity");
                            var fxy = Arr(Req(fo, "at"), fat + ".at", 2);
                            r.X = (float)Num(fxy[0], fat); r.Y = (float)Num(fxy[1], fat);
                        }
                        if (r.Dur < 1) Errors.Add($"{fat}: bad dur");
                        sum += r.Dur;
                        L.Runs[k] = r;
                    }
                    if (sum != Frames) Errors.Add($"{at}: frame durations add up to {sum}, the loop has {Frames}");
                }
                if (!lightIds.Add(L.Id)) Errors.Add($"{at}: id \"{L.Id}\" is used twice");
                if (L.Id.Length == 0 || L.Id.Contains("/") || L.Id.Contains(Separator)) Errors.Add($"{at}.id \"{L.Id}\" is not an id");
                if (L.Layer != null && !layerIds.Contains(L.Layer)) Errors.Add($"{at}: layer \"{L.Layer}\" is not a layer");
                Lights[i] = L;
            }
            for (int i = 0; i < Glow.Length; i++)
                if (Glow[i].Light != null && !lightIds.Contains(Glow[i].Light)) Errors.Add($"glow[{i}]: light \"{Glow[i].Light}\" is not listed in lights");
        }

        static object Req(Dictionary<string, object> o, string key)
        {
            if (!o.TryGetValue(key, out var v) || v == null) throw new PxaJsonException(key + " is missing");
            return v;
        }

        static Dictionary<string, object> Obj(object v, string at) => v as Dictionary<string, object> ?? throw new PxaJsonException(at + " must be an object");
        static List<object> Arr(object v, string at) => v as List<object> ?? throw new PxaJsonException(at + " must be an array");
        static List<object> Arr(object v, string at, int n)
        {
            var a = Arr(v, at);
            return a.Count == n ? a : throw new PxaJsonException($"{at} must have {n} numbers");
        }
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
    }
}
