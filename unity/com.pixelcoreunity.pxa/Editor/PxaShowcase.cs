using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// PXA &gt; Create Showcase Scene: one scene that plays every PXA clip at once (one group per sheet, one cell per
    /// clip), on a mid-grey camera background and again on a dark backdrop. Everything it generates lives under one
    /// root GameObject (<see cref="RootName"/>) and one folder (the scene's folder): a rebuild replaces the root and
    /// reuses the controllers and the backdrop sprite at the same paths, so GUIDs stay the same. No runtime code:
    /// the cells are plain SpriteRenderer + Animator + TextMesh, the camera helpers are editor menu items.
    /// The layout (cells per line, sheet columns, dark block below or beside) is chosen for the Game view size so that
    /// everything is visible at the largest integer zoom; see <see cref="PlanLayout"/>.
    /// </summary>
    public static class PxaShowcase
    {
        public const string DefaultScenePath = "Assets/__PxaShowcase__/Showcase.unity";
        public const string RootName = "PXA Showcase";
        public const string CameraName = "Camera";
        public const string GreyBlockName = "Grey background";
        public const string DarkBlockName = "Dark background";
        public const string ControllersFolder = "Controllers";
        public const string BackdropFile = "Backdrop.png";
        public static readonly Vector2 DefaultView = new Vector2(1920, 1080);

        public static readonly Color GreyBackground = new Color(0.5f, 0.5f, 0.5f, 1);
        public static readonly Color DarkBackground = new Color(0.11f, 0.11f, 0.13f, 1);
        static readonly Color GreyText = new Color(0, 0, 0, 1);
        static readonly Color DarkText = new Color(0.9f, 0.9f, 0.9f, 1);

        const string PixelPerfectTypeUrp = "UnityEngine.Rendering.Universal.PixelPerfectCamera, Unity.RenderPipelines.Universal.2D.Runtime";
        const string PixelPerfectTypeLegacy = "UnityEngine.U2D.PixelPerfectCamera, Unity.2D.PixelPerfect";
        const int FontSize = 16;               // glyph raster size (close to the 2x screen size: little minification blur); world size comes from characterSize
        const float TextMeshUnitsPerFontPixel = 0.1f;   // TextMesh: world = font px × characterSize × 0.1
        const float LabelPx = 8, TitlePx = 12, HeadingPx = 14;   // text heights in reference pixels
        const float LabelGapPx = 2, SheetGapPx = 12, ColumnGapPx = 16, BlockGapPx = 36, BackdropPadPx = 24;
        const float FitMargin = 0.04f;         // fraction of the content size kept free around it
        const float HoldSeconds = 0.5f;        // non-looping clips hold their last frame, then restart
        const FontStyle TextStyle = FontStyle.Bold;   // thin regular strokes wash out on mid-grey

        public sealed class Report
        {
            public GameObject Root;
            public Camera Camera;
            public int Sheets, Clips, Cells, SkippedSheets, MissingClips;
            public bool PixelPerfect;
            /// <summary>The dark block was asked for but left out: with it nothing fits the view at 1x, without it the grid does.</summary>
            public bool DarkOmitted;
            public float ReferencePpu;
            /// <summary>The chosen layout and the integer zoom it gets in <see cref="View"/> (0 = does not fit at 1x).</summary>
            public Layout Layout;
            public Vector2 View;
            public Bounds Content;
            public readonly List<string> Controllers = new List<string>();
        }

        /// <summary>One layout candidate: cells per line inside a sheet, sheet columns per block, dark block placement.</summary>
        public struct Layout
        {
            public int PerLine, Columns;
            public bool DarkRight;
            public Vector2 Size;     // world units, whole grid incl. labels and the dark backdrop
            public int Zoom;         // largest integer zoom at which Size fits the view (0 = not even 1x)
            public float Scale;      // continuous fit scale (screen px per sprite px)
            public override string ToString() =>
                $"{PerLine} cell(s)/line, {Columns} column(s), dark block {(DarkRight ? "right" : "below")}, zoom {Zoom}x";
        }

        // ---- menu ---------------------------------------------------------------------------------------------------

        [MenuItem("PXA/Create Showcase Scene", false, 0)]
        static void CreateShowcaseSceneMenu() => CreateOrRebuild(DefaultScenePath, PxaMenu.FindSheets());

        [MenuItem("PXA/Create Showcase Scene", true)]
        static bool CreateShowcaseSceneValidate() => !EditorApplication.isPlayingOrWillChangePlaymode;

        [MenuItem("PXA/Showcase Fit to View", false, 20)] static void FitToViewMenu() => FitToView();
        [MenuItem("PXA/Showcase Zoom 1x", false, 21)] static void Zoom1() => Zoom(1);
        [MenuItem("PXA/Showcase Zoom 2x", false, 22)] static void Zoom2() => Zoom(2);
        [MenuItem("PXA/Showcase Zoom 4x", false, 23)] static void Zoom4() => Zoom(4);

        [MenuItem("PXA/Showcase Fit to View", true)]
        [MenuItem("PXA/Showcase Zoom 1x", true)]
        [MenuItem("PXA/Showcase Zoom 2x", true)]
        [MenuItem("PXA/Showcase Zoom 4x", true)]
        static bool ZoomValidate() => FindShowcaseCamera() != null;

        /// <summary>
        /// Opens (or creates) the showcase scene, rebuilds it from <paramref name="sheets"/> and saves it. A scene that
        /// is already loaded is rebuilt where it is; otherwise the user is asked to save modified scenes first and the
        /// showcase scene is opened on its own. Returns false when nothing was built (cancelled, Play mode).
        /// </summary>
        public static bool CreateOrRebuild(string scenePath, IList<string> sheets)
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode)
            {
                Debug.LogWarning("[PXA] Exit Play mode before creating the showcase scene.");
                return false;
            }
            var scene = SceneManager.GetSceneByPath(scenePath);
            if (!scene.IsValid() || !scene.isLoaded)
            {
                if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return false;
                EnsureFolder(Dir(scenePath));
                scene = File.Exists(scenePath)
                    ? EditorSceneManager.OpenScene(scenePath, OpenSceneMode.Single)
                    : EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            }
            var r = Build(scene, sheets, Dir(scenePath));
            if (!EditorSceneManager.SaveScene(scene, scenePath))
            {
                Debug.LogWarning($"[PXA] Could not save the showcase scene to {scenePath}.");
                return false;
            }
            if (SceneManager.GetActiveScene() != scene && scene.isLoaded) SceneManager.SetActiveScene(scene);
            FrameSceneView(r.Root);
            Debug.Log(r.Sheets == 0
                ? $"[PXA] Showcase: no PXA sheets found. Saved an empty showcase to {scenePath}."
                : $"[PXA] Showcase: {r.Sheets} sheet(s), {r.Clips} clip(s) in {scenePath}; {r.Layout} for a {r.View.x:0}x{r.View.y:0} Game view." +
                  (r.Layout.Zoom == 0 ? $" Too large for 1x: shown scaled down to {r.Layout.Scale:0.##}x (not pixel perfect)." : "") +
                  (r.DarkOmitted ? " The dark contrast block is left out (with it the grid does not fit at 1x)." : "") +
                  " Press Play to animate." +
                  (r.MissingClips > 0 ? $" {r.MissingClips} clip(s) not found (reimport the sheet)." : "") +
                  (r.SkippedSheets > 0 ? $" {r.SkippedSheets} sheet(s) skipped (invalid manifest)." : ""));
            return true;
        }

        // ---- build ----------------------------------------------------------------------------------------------

        sealed class Cell
        {
            public PxaAnimInfo Anim;
            public AnimationClip Clip;
            public string BindingPath, LabelText;
            public Sprite FirstSprite;
            public AnimatorController Controller;
            public float LabelWidth;
        }

        sealed class Row
        {
            public string AssetId, PngPath, Title;
            public float Ppu, Left, Right, Above, Below;   // sprite box around the pivot, pixels
            public readonly List<Cell> Cells = new List<Cell>();
            // world-unit metrics, filled by Measure
            public float CellW, CellH, ColW, Gap, TitleW, TitleH, LineH;
        }

        /// <summary>
        /// Replaces the <see cref="RootName"/> GameObject of <paramref name="scene"/> with a fresh grid for
        /// <paramref name="sheets"/> (PNG paths of PXA sheets), laid out for <paramref name="view"/> (default: the
        /// main Game view size, else 1920x1080). Controllers and the backdrop sprite go to
        /// <paramref name="generatedFolder"/> and are reused when they exist. Does not save anything else.
        /// </summary>
        public static Report Build(Scene scene, IList<string> sheets, string generatedFolder, bool darkBlock = true, Vector2? view = null)
        {
            var r = new Report();
            foreach (var go in scene.GetRootGameObjects())
                if (go.name == RootName) UnityEngine.Object.DestroyImmediate(go);

            var rows = CollectRows(sheets ?? Array.Empty<string>(), generatedFolder, r);
            r.ReferencePpu = ReferencePpu(rows);
            float refPpu = r.ReferencePpu, tu = 1 / refPpu;
            bool hasDark = darkBlock && rows.Count > 0;

            var font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            var spriteMat = AssetDatabase.LoadAssetAtPath<Material>(PxaMenu.UnlitMaterialPath);   // null without URP
            string greyHeading = $"PXA showcase: {r.Sheets} sheet(s), {r.Clips} clip(s), mid-grey background";
            const string darkHeading = "dark background (contrast check)";
            Measure(rows, refPpu, font);
            float headingW = Mathf.Max(TextWidth(font, greyHeading, CharSize(HeadingPx * tu)), TextWidth(font, darkHeading, CharSize(HeadingPx * tu)));

            r.View = view ?? ViewSize(null);
            r.Layout = PlanLayout(rows, headingW, refPpu, hasDark, r.View);
            if (hasDark && r.Layout.Zoom == 0)
            {
                // pixel-exact first: the contrast copy goes when only the grey grid fits at an integer zoom
                var alone = PlanLayout(rows, headingW, refPpu, false, r.View);
                if (alone.Zoom >= 1) { r.Layout = alone; hasDark = false; r.DarkOmitted = true; }
            }

            var root = new GameObject(RootName);
            SceneManager.MoveGameObjectToScene(root, scene);
            r.Root = root;

            var grey = Block(root.transform, GreyBlockName, rows, Vector2.zero, r.Layout, refPpu, font, spriteMat, GreyText, greyHeading);
            r.Cells += CountCells(grey);
            var size = BlockSize(rows, r.Layout.PerLine, r.Layout.Columns, headingW, tu);
            var content = new Bounds(new Vector3(size.x / 2, -size.y / 2, 0), new Vector3(size.x, size.y, 0));
            if (hasDark)
            {
                float pad = BackdropPadPx * tu, gap = BlockGapPx * tu;
                var origin = r.Layout.DarkRight ? new Vector2(size.x + gap + pad, 0) : new Vector2(0, -(size.y + gap + pad));
                var dark = Block(root.transform, DarkBlockName, rows, origin, r.Layout, refPpu, font, spriteMat, DarkText, darkHeading);
                r.Cells += CountCells(dark);
                var bg = new Bounds(new Vector3(origin.x + size.x / 2, origin.y - size.y / 2, 0), new Vector3(size.x + 2 * pad, size.y + 2 * pad, 0));
                var backdrop = new GameObject("Backdrop");
                backdrop.transform.SetParent(dark, false);
                backdrop.transform.localPosition = new Vector3(bg.center.x, bg.center.y, 0);
                backdrop.transform.SetAsFirstSibling();
                var sr = backdrop.AddComponent<SpriteRenderer>();
                sr.sprite = EnsureBackdropSprite(generatedFolder);
                if (spriteMat != null) sr.sharedMaterial = spriteMat;
                sr.color = DarkBackground;
                sr.sortingOrder = -100;
                var unit = sr.sprite != null ? sr.sprite.bounds.size : Vector3.one;
                backdrop.transform.localScale = new Vector3(bg.size.x / Mathf.Max(unit.x, 1e-6f), bg.size.y / Mathf.Max(unit.y, 1e-6f), 1);
                content.Encapsulate(bg);
            }
            r.Content = content;

            r.Camera = MakeCamera(root.transform, content, refPpu, r.View, out r.PixelPerfect);
            foreach (var row in rows)
                foreach (var c in row.Cells)
                    if (c.Controller != null && !r.Controllers.Contains(AssetDatabase.GetAssetPath(c.Controller)))
                        r.Controllers.Add(AssetDatabase.GetAssetPath(c.Controller));
            if (scene.IsValid()) EditorSceneManager.MarkSceneDirty(scene);
            return r;
        }

        static int CountCells(Transform block)
        {
            int n = 0;
            foreach (var a in block.GetComponentsInChildren<Animator>(true)) if (a != null) n++;
            return n;
        }

        static List<Row> CollectRows(IList<string> sheets, string folder, Report r)
        {
            var rows = new List<Row>();
            var settingsPath = PxaSettings.instance.clipBindingPath ?? "";
            foreach (var png in sheets)
            {
                var m = PxaManifest.Load(PxaManifest.ManifestPathFor(png));
                if (!m.Ok) { r.SkippedSheets++; continue; }
                if (m.Animations.Length == 0) continue;
                var sprites = new Dictionary<string, Sprite>(StringComparer.Ordinal);
                foreach (var o in AssetDatabase.LoadAllAssetsAtPath(png)) if (o is Sprite sp) sprites[sp.name] = sp;
                if (sprites.Count == 0) { r.SkippedSheets++; continue; }

                var row = new Row { AssetId = m.AssetId, PngPath = png };
                var byName = new Dictionary<string, PxaSpriteInfo>(StringComparer.Ordinal);
                foreach (var s in m.Sprites) byName[s.Name] = s;
                var clips = PxaClipBuilder.FindClips(png, m.AssetId);
                var opaque = OpaqueBoxes(png, m);
                foreach (var a in m.Animations)
                {
                    foreach (var f in a.Frames)
                        if (byName.TryGetValue(f.Sprite, out var s))
                        {
                            // the drawn px around the pivot (the whole cell when the PNG cannot be read)
                            var o = opaque != null && opaque.TryGetValue(s.Name, out var ob) ? ob : new RectInt(0, 0, s.W, s.H);
                            if (o.width <= 0) continue;
                            row.Left = Math.Max(row.Left, (float)(s.PivotX - o.x));
                            row.Right = Math.Max(row.Right, (float)(o.xMax - s.PivotX));
                            row.Above = Math.Max(row.Above, (float)(s.PivotY - o.y));
                            row.Below = Math.Max(row.Below, (float)(o.yMax - s.PivotY));
                        }
                    if (!clips.TryGetValue(a.Clip, out var clipPath)) { r.MissingClips++; continue; }
                    var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(clipPath);
                    if (clip == null) { r.MissingClips++; continue; }
                    var imp = AssetImporter.GetAtPath(clipPath);
                    string binding = PxaClipBuilder.TryParseClipUserData(imp != null ? imp.userData : null, out _, out var recorded)
                        ? recorded : settingsPath;
                    sprites.TryGetValue(a.Frames[0].Sprite, out var first);
                    row.Cells.Add(new Cell
                    {
                        Anim = a,
                        Clip = clip,
                        BindingPath = binding ?? "",
                        FirstSprite = first,
                        LabelText = LabelFor(m.AssetId, a),
                        Controller = EnsureController(folder, m.AssetId, a.Clip, clip, AssetDatabase.AssetPathToGUID(clipPath)),
                    });
                }
                if (row.Cells.Count == 0) continue;
                foreach (var sp in sprites.Values) { row.Ppu = sp.pixelsPerUnit; break; }
                row.Title = $"{m.AssetId}  ({row.Ppu:0.##} ppu, {row.Cells.Count} clip(s))";
                rows.Add(row);
                r.Sheets++;
                r.Clips += row.Cells.Count;
            }
            rows.Sort((a, b) =>
            {
                int c = string.CompareOrdinal(a.AssetId, b.AssetId);
                return c != 0 ? c : string.CompareOrdinal(a.PngPath, b.PngPath);
            });
            return rows;
        }

        /// <summary>
        /// The drawn (alpha &gt; 0) box of every sprite of a sheet, in its cell (top-left origin, px); null when the PNG
        /// cannot be read. The layout packs what is drawn, not the transparent margins of the cells.
        /// </summary>
        internal static Dictionary<string, RectInt> OpaqueBoxes(string png, PxaManifest m)
        {
            var tex = new Texture2D(2, 2, TextureFormat.RGBA32, false);
            try
            {
                if (!tex.LoadImage(File.ReadAllBytes(png)) || tex.width != m.Texture.Width || tex.height != m.Texture.Height) return null;
                var px = tex.GetPixels32();
                int tw = tex.width, th = tex.height;
                var d = new Dictionary<string, RectInt>(StringComparer.Ordinal);
                foreach (var s in m.Sprites)
                {
                    int x0 = int.MaxValue, y0 = int.MaxValue, x1 = -1, y1 = -1;
                    for (int y = 0; y < s.H; y++)
                    {
                        int row = (th - 1 - (s.Y + y)) * tw;   // texture rows run bottom-up
                        for (int x = 0; x < s.W; x++)
                            if (px[row + s.X + x].a > 0) { x0 = Math.Min(x0, x); y0 = Math.Min(y0, y); x1 = Math.Max(x1, x); y1 = Math.Max(y1, y); }
                    }
                    d[s.Name] = x1 < 0 ? new RectInt(0, 0, 0, 0) : new RectInt(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
                }
                return d;
            }
            catch (IOException) { return null; }
            finally { UnityEngine.Object.DestroyImmediate(tex); }
        }

        /// <summary>Cell label: animation, view, facing. The sheet title above the cells names the asset.</summary>
        public static string LabelFor(string assetId, PxaAnimInfo a)
        {
            var s = a.Name;
            if (!string.IsNullOrEmpty(a.View)) s += " / " + a.View;
            if (!string.IsNullOrEmpty(a.Facing)) s += " " + a.Facing;
            return s;
        }

        /// <summary>Most common sprite PPU of the rows (ties: the larger); 32 when there are no rows.</summary>
        static float ReferencePpu(List<Row> rows)
        {
            var count = new Dictionary<float, int>();
            foreach (var row in rows) count[row.Ppu] = (count.TryGetValue(row.Ppu, out var n) ? n : 0) + 1;
            float best = 0; int bestN = 0;
            foreach (var kv in count)
                if (kv.Value > bestN || (kv.Value == bestN && kv.Key > best)) { best = kv.Key; bestN = kv.Value; }
            return best > 0 ? best : Mathf.Max(1, PxaSettings.instance.defaultPixelsPerUnit);
        }

        // ---- layout -------------------------------------------------------------------------------------------------

        static float CharSize(float height) => height / (FontSize * TextMeshUnitsPerFontPixel);

        static void Measure(List<Row> rows, float refPpu, Font font)
        {
            float tu = 1 / refPpu;
            foreach (var row in rows)
            {
                float u = 1 / row.Ppu;
                row.CellW = (row.Left + row.Right) * u;
                row.CellH = (row.Above + row.Below) * u;
                row.ColW = row.CellW;
                foreach (var c in row.Cells)
                {
                    c.LabelWidth = TextWidth(font, c.LabelText, CharSize(LabelPx * tu));
                    row.ColW = Mathf.Max(row.ColW, c.LabelWidth);
                }
                row.Gap = Mathf.Max(6 * tu, 0.1f * Mathf.Max(row.CellW, row.CellH));
                row.TitleW = TextWidth(font, row.Title, CharSize(TitlePx * tu));
                row.TitleH = TitlePx * 1.5f * tu;
                row.LineH = row.CellH + (LabelGapPx + LabelPx * 1.25f) * tu;
            }
        }

        static int PerLine(Row row, int k) => Mathf.Max(1, Mathf.Min(k, row.Cells.Count));

        static Vector2 SheetSize(Row row, int k)
        {
            int per = PerLine(row, k), lines = (row.Cells.Count + per - 1) / per;
            return new Vector2(Mathf.Max(row.TitleW, per * row.ColW + (per - 1) * row.Gap),
                row.TitleH + lines * row.LineH + (lines - 1) * row.Gap);
        }

        /// <summary>
        /// Sheets split into at most <paramref name="columns"/> columns: in order, or tallest first into the shortest
        /// column (each column keeps the sheet order); the split with the lower tallest column wins, ties in order.
        /// </summary>
        static List<List<int>> SplitColumns(List<Row> rows, int k, int columns, float tu)
        {
            var inOrder = SplitInOrder(rows, k, columns, tu);
            var balanced = SplitBalanced(rows, k, columns, tu);
            return ColumnsHeight(rows, balanced, k, tu) < ColumnsHeight(rows, inOrder, k, tu) - 1e-5f ? balanced : inOrder;
        }

        static float ColumnsHeight(List<Row> rows, List<List<int>> cols, int k, float tu)
        {
            float h = 0;
            foreach (var c in cols)
            {
                float ch = 0;
                foreach (var i in c) ch += (ch > 0 ? SheetGapPx * tu : 0) + SheetSize(rows[i], k).y;
                h = Mathf.Max(h, ch);
            }
            return h;
        }

        static List<List<int>> SplitBalanced(List<Row> rows, int k, int columns, float tu)
        {
            int m = Mathf.Max(1, Mathf.Min(columns, rows.Count));
            var cols = new List<List<int>>();
            var heights = new float[m];
            for (int c = 0; c < m; c++) cols.Add(new List<int>());
            var order = new List<int>();
            for (int i = 0; i < rows.Count; i++) order.Add(i);
            order.Sort((a, b) => { int c = SheetSize(rows[b], k).y.CompareTo(SheetSize(rows[a], k).y); return c != 0 ? c : a.CompareTo(b); });
            foreach (var i in order)
            {
                int best = 0;
                for (int c = 1; c < m; c++) if (heights[c] < heights[best] - 1e-6f) best = c;
                heights[best] += (cols[best].Count > 0 ? SheetGapPx * tu : 0) + SheetSize(rows[i], k).y;
                cols[best].Add(i);
            }
            cols.RemoveAll(c => c.Count == 0);
            foreach (var c in cols) c.Sort();
            cols.Sort((a, b) => a[0].CompareTo(b[0]));
            return cols;
        }

        static List<List<int>> SplitInOrder(List<Row> rows, int k, int columns, float tu)
        {
            var cols = new List<List<int>>();
            float total = 0;
            for (int i = 0; i < rows.Count; i++) total += SheetSize(rows[i], k).y + (i > 0 ? SheetGapPx * tu : 0);
            float target = total / Mathf.Max(1, columns);
            List<int> cur = null;
            float curH = 0;
            for (int i = 0; i < rows.Count; i++)
            {
                float h = SheetSize(rows[i], k).y;
                if (cur == null || (cur.Count > 0 && curH + SheetGapPx * tu + h > target * 1.0001f && cols.Count < columns))
                {
                    cur = new List<int>();
                    cols.Add(cur);
                    curH = 0;
                }
                curH += (cur.Count > 0 ? SheetGapPx * tu : 0) + h;
                cur.Add(i);
            }
            return cols;
        }

        /// <summary>Size of one block (heading + sheet columns), world units.</summary>
        static Vector2 BlockSize(List<Row> rows, int k, int columns, float headingW, float tu)
        {
            float w = 0, h = 0;
            var cols = SplitColumns(rows, k, columns, tu);
            for (int c = 0; c < cols.Count; c++)
            {
                float cw = 0, ch = 0;
                foreach (var i in cols[c])
                {
                    var s = SheetSize(rows[i], k);
                    cw = Mathf.Max(cw, s.x);
                    ch += (ch > 0 ? SheetGapPx * tu : 0) + s.y;
                }
                w += (c > 0 ? ColumnGapPx * tu : 0) + cw;
                h = Mathf.Max(h, ch);
            }
            return new Vector2(Mathf.Max(w, headingW), (HeadingPx + TitlePx) * tu + h);
        }

        /// <summary>Screen pixels the content needs at 1x (with the fit margin) for a world size.</summary>
        static Vector2 PixelsAt1x(Vector2 size, float ppu) =>
            new Vector2(size.x * ppu * (1 + FitMargin) + 2, size.y * ppu * (1 + FitMargin) + 2);

        /// <summary>
        /// Tries every cells-per-line (1..most clips of a sheet), sheet-column count (1..sheets) and dark block
        /// placement (below / right) and keeps the one with the largest integer zoom that shows everything in
        /// <paramref name="view"/> (its real aspect, not a fixed 16:9); at equal zoom the least wrapped layout, then
        /// the aspect closest to the view. When nothing fits at 1x, the layout with the largest (fractional) scale
        /// wins and the camera scales down (not pixel perfect).
        /// </summary>
        static Layout PlanLayout(List<Row> rows, float headingW, float refPpu, bool hasDark, Vector2 view)
        {
            float tu = 1 / refPpu;
            int maxCells = 1;
            foreach (var row in rows) maxCells = Mathf.Max(maxCells, row.Cells.Count);
            float viewAspect = view.x / view.y;
            Layout best = default;
            float bestAspectErr = float.MaxValue;
            bool first = true;
            for (int k = maxCells; k >= 1; k--)
                for (int m = 1; m <= Mathf.Max(1, rows.Count); m++)
                {
                    var block = BlockSize(rows, k, m, headingW, tu);
                    for (int d = 0; d < (hasDark ? 2 : 1); d++)
                    {
                        bool right = d == 1;
                        float pad = BackdropPadPx * tu, gap = BlockGapPx * tu;
                        var size = !hasDark ? block
                            : right ? new Vector2(2 * block.x + gap + 2 * pad, block.y + 2 * pad)
                            : new Vector2(block.x + 2 * pad, 2 * block.y + gap + 2 * pad);
                        var px = PixelsAt1x(size, refPpu);
                        float scale = Mathf.Min(view.x / px.x, view.y / px.y);
                        int zoom = Mathf.FloorToInt(scale);
                        float aspectErr = Mathf.Abs(Mathf.Log(px.x / px.y / viewAspect));
                        var cand = new Layout { PerLine = k, Columns = m, DarkRight = right, Size = size, Zoom = zoom, Scale = scale };
                        // k runs from "no wrapping" down, so at equal zoom the least wrapped layout is kept; among
                        // equally wrapped ones (columns, dark block side) the aspect closest to the view wins.
                        bool better = first
                            || (zoom > 0 || best.Zoom > 0
                                ? zoom > best.Zoom || (zoom == best.Zoom && k == best.PerLine && aspectErr < bestAspectErr - 1e-4f)
                                : scale > best.Scale + 1e-6f);
                        if (better) { best = cand; bestAspectErr = aspectErr; first = false; }
                    }
                    if (rows.Count == 0) break;
                }
            return best;
        }

        /// <summary>Builds one block (heading + sheets) with its top-left corner at <paramref name="origin"/>.</summary>
        static Transform Block(Transform root, string name, List<Row> rows, Vector2 origin, Layout layout, float refPpu, Font font,
            Material spriteMat, Color textColor, string heading)
        {
            var block = new GameObject(name).transform;
            block.SetParent(root, false);
            float tu = 1 / refPpu;
            float x0 = Snap(origin.x, refPpu), y0 = Snap(origin.y, refPpu);
            var head = MakeText(block, "Heading", heading, font, HeadingPx * tu, TextAnchor.UpperLeft, textColor, out _);
            head.transform.localPosition = new Vector3(x0, y0, 0);

            float cx = x0;
            foreach (var col in SplitColumns(rows, layout.PerLine, layout.Columns, tu))
            {
                float cy = y0 - (HeadingPx + TitlePx) * tu, colW = 0;
                foreach (var i in col)
                {
                    var size = Sheet(block, rows[i], new Vector2(cx, cy), layout.PerLine, refPpu, font, spriteMat, textColor);
                    colW = Mathf.Max(colW, size.x);
                    cy -= size.y + SheetGapPx * tu;
                }
                cx += colW + ColumnGapPx * tu;
            }
            return block;
        }

        /// <summary>One sheet: title, then its cells wrapped at <paramref name="k"/> per line. Returns its size.</summary>
        static Vector2 Sheet(Transform block, Row row, Vector2 topLeft, int k, float refPpu, Font font, Material spriteMat, Color textColor)
        {
            float tu = 1 / refPpu, u = 1 / row.Ppu;
            var rowGo = new GameObject(row.AssetId).transform;
            rowGo.SetParent(block, false);
            var title = MakeText(rowGo, "Title", row.Title, font, TitlePx * tu, TextAnchor.UpperLeft, textColor, out _);
            title.transform.localPosition = new Vector3(Snap(topLeft.x, refPpu), Snap(topLeft.y, refPpu), 0);

            int per = PerLine(row, k);
            for (int idx = 0; idx < row.Cells.Count; idx++)
            {
                var c = row.Cells[idx];
                int line = idx / per, col = idx % per;
                float left = topLeft.x + col * (row.ColW + row.Gap);
                float top = topLeft.y - row.TitleH - line * (row.LineH + row.Gap);
                float centre = left + row.ColW / 2;
                // Pivots sit on the sheet's pixel grid (manifest pivots are whole pixels), so sprite texels land on
                // screen pixels; text sits on the reference grid (fewer half-pixel blurred glyphs).
                float pivotX = Snap(centre - (row.Right - row.Left) * u / 2, row.Ppu);
                float pivotY = Snap(top - row.Above * u, row.Ppu);
                float labelTop = Snap(pivotY - row.Below * u - LabelGapPx * tu, refPpu);
                float labelLeft = Snap(centre - c.LabelWidth / 2, refPpu);

                var cellGo = new GameObject(c.Anim.Clip);
                cellGo.transform.SetParent(rowGo, false);
                cellGo.transform.localPosition = new Vector3(pivotX, pivotY, 0);
                var label = MakeText(cellGo.transform, "Label", c.LabelText, font, LabelPx * tu, TextAnchor.UpperLeft, textColor, out _);
                label.transform.localPosition = new Vector3(labelLeft - pivotX, labelTop - pivotY, 0);

                var animator = cellGo.AddComponent<Animator>();
                animator.runtimeAnimatorController = c.Controller;
                animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
                var target = Child(cellGo.transform, c.BindingPath);
                var sr = target.gameObject.AddComponent<SpriteRenderer>();
                sr.sprite = c.FirstSprite;
                if (spriteMat != null) sr.sharedMaterial = spriteMat;
            }
            return SheetSize(row, k);
        }

        static float Snap(float v, float ppu) => Mathf.Round(v * ppu) / ppu;

        static Transform Child(Transform t, string path)
        {
            if (string.IsNullOrEmpty(path)) return t;
            foreach (var part in path.Split('/'))
            {
                if (part.Length == 0) continue;
                var next = t.Find(part);
                if (next == null)
                {
                    next = new GameObject(part).transform;
                    next.SetParent(t, false);
                }
                t = next;
            }
            return t;
        }

        static TextMesh MakeText(Transform parent, string name, string text, Font font, float height, TextAnchor anchor, Color color, out float width)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var tm = go.AddComponent<TextMesh>();
            tm.text = text;
            tm.font = font;
            tm.fontSize = FontSize;
            tm.fontStyle = TextStyle;
            tm.characterSize = height / (FontSize * TextMeshUnitsPerFontPixel);
            tm.anchor = anchor;
            tm.alignment = TextAlignment.Left;
            tm.color = color;
            var mr = go.GetComponent<MeshRenderer>();
            if (font != null) mr.sharedMaterial = font.material;
            mr.sortingOrder = 100;
            width = TextWidth(font, text, tm.characterSize);
            return tm;
        }

        /// <summary>Sum of glyph advances in world units (the layout needs it before the mesh exists).</summary>
        public static float TextWidth(Font font, string text, float characterSize)
        {
            if (font == null || string.IsNullOrEmpty(text)) return 0;
            font.RequestCharactersInTexture(text, FontSize, TextStyle);
            float w = 0;
            foreach (var ch in text)
                if (font.GetCharacterInfo(ch, out var ci, FontSize, TextStyle)) w += ci.advance;
            return w * characterSize * TextMeshUnitsPerFontPixel;
        }

        // ---- generated assets -------------------------------------------------------------------------------------

        /// <summary>
        /// One controller per clip at <c>&lt;folder&gt;/Controllers/&lt;asset&gt;__&lt;clip&gt;__&lt;clip GUID[0..8]&gt;.controller</c>:
        /// a single state that plays the clip; a non-looping clip holds its last frame for <see cref="HoldSeconds"/> and
        /// restarts. An existing controller is only rewritten when it no longer matches.
        /// </summary>
        static AnimatorController EnsureController(string folder, string assetId, string clipName, AnimationClip clip, string clipGuid)
        {
            string dir = folder + "/" + ControllersFolder;
            EnsureFolder(dir);
            string path = $"{dir}/{Safe(assetId)}__{Safe(clipName)}__{clipGuid.Substring(0, Math.Min(8, clipGuid.Length))}.controller";
            var c = AssetDatabase.LoadAssetAtPath<AnimatorController>(path);
            if (c == null)
            {
                if (File.Exists(path)) return null;   // something else is there; never write "<name> 1.controller"
                c = AnimatorController.CreateAnimatorControllerAtPath(path);
            }
            if (!Matches(c, clip))
            {
                Configure(c, clip);
                EditorUtility.SetDirty(c);
                AssetDatabase.SaveAssetIfDirty(c);
            }
            return c;
        }

        static float ExitTime(AnimationClip clip) => clip.length > 0 ? (clip.length + HoldSeconds) / clip.length : 1;

        static bool Loops(AnimationClip clip) => AnimationUtility.GetAnimationClipSettings(clip).loopTime;

        static bool Matches(AnimatorController c, AnimationClip clip)
        {
            if (c.layers.Length != 1 || c.parameters.Length != 0) return false;
            var sm = c.layers[0].stateMachine;
            if (sm.states.Length != 1 || sm.anyStateTransitions.Length != 0 || sm.entryTransitions.Length != 0) return false;
            var st = sm.states[0].state;
            if (sm.defaultState != st || st.motion != clip || st.name != clip.name) return false;
            if (Loops(clip)) return st.transitions.Length == 0;
            if (st.transitions.Length != 1) return false;
            var t = st.transitions[0];
            return t.destinationState == st && t.hasExitTime && Mathf.Abs(t.exitTime - ExitTime(clip)) < 1e-4f && t.duration == 0;
        }

        static void Configure(AnimatorController c, AnimationClip clip)
        {
            while (c.layers.Length > 1) c.RemoveLayer(c.layers.Length - 1);
            if (c.layers.Length == 0) c.AddLayer("Base Layer");
            while (c.parameters.Length > 0) c.RemoveParameter(c.parameters[0]);
            var sm = c.layers[0].stateMachine;
            foreach (var t in sm.anyStateTransitions) sm.RemoveAnyStateTransition(t);
            foreach (var t in sm.entryTransitions) sm.RemoveEntryTransition(t);
            foreach (var s in sm.states) sm.RemoveState(s.state);
            foreach (var s in sm.stateMachines) sm.RemoveStateMachine(s.stateMachine);
            var st = sm.AddState(clip.name);
            st.motion = clip;
            st.writeDefaultValues = true;
            sm.defaultState = st;
            if (!Loops(clip))
            {
                var t = st.AddTransition(st);
                t.hasExitTime = true;
                t.exitTime = ExitTime(clip);
                t.hasFixedDuration = true;
                t.duration = 0;
            }
        }

        /// <summary>A 4×4 white sprite (1 unit) for the dark backdrop; written once, then only its import settings are checked.</summary>
        static Sprite EnsureBackdropSprite(string folder)
        {
            EnsureFolder(folder);
            string path = folder + "/" + BackdropFile;
            if (!File.Exists(path))
            {
                var t = new Texture2D(4, 4, TextureFormat.RGBA32, false);
                try
                {
                    var px = new Color32[16];
                    for (int i = 0; i < px.Length; i++) px[i] = new Color32(255, 255, 255, 255);
                    t.SetPixels32(px);
                    File.WriteAllBytes(path, t.EncodeToPNG());
                }
                finally { UnityEngine.Object.DestroyImmediate(t); }
                AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceSynchronousImport);
            }
            if (AssetImporter.GetAtPath(path) is TextureImporter ti &&
                (ti.textureType != TextureImporterType.Sprite || ti.spriteImportMode != SpriteImportMode.Single ||
                 ti.spritePixelsPerUnit != 4 || ti.filterMode != FilterMode.Point || ti.mipmapEnabled))
            {
                ti.textureType = TextureImporterType.Sprite;
                ti.spriteImportMode = SpriteImportMode.Single;
                ti.spritePixelsPerUnit = 4;
                ti.filterMode = FilterMode.Point;
                ti.mipmapEnabled = false;
                ti.textureCompression = TextureImporterCompression.Uncompressed;
                ti.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Sprite>(path);
        }

        static string Safe(string s)
        {
            var bad = Path.GetInvalidFileNameChars();
            var chars = s.ToCharArray();
            for (int i = 0; i < chars.Length; i++)
                if (Array.IndexOf(bad, chars[i]) >= 0 || chars[i] == '.') chars[i] = '_';
            return new string(chars);
        }

        static string Dir(string assetPath)
        {
            int slash = assetPath.LastIndexOf('/');
            return slash > 0 ? assetPath.Substring(0, slash) : "Assets";
        }

        static void EnsureFolder(string folder)
        {
            if (AssetDatabase.IsValidFolder(folder)) return;
            var parent = Dir(folder);
            EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, folder.Substring(parent.Length + 1));
        }

        // ---- camera -------------------------------------------------------------------------------------------------

        static Camera MakeCamera(Transform root, Bounds content, float ppu, Vector2 view, out bool pixelPerfect)
        {
            var go = new GameObject(CameraName);
            go.transform.SetParent(root, false);
            go.tag = "MainCamera";
            var cam = go.AddComponent<Camera>();
            cam.orthographic = true;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = GreyBackground;
            cam.nearClipPlane = 0.3f;
            cam.farClipPlane = 100;
            // Avoids the "no audio listeners" Play mode warning. By name: the audio module is not a package dependency.
            var listener = Type.GetType("UnityEngine.AudioListener, UnityEngine.AudioModule");
            if (listener != null) go.AddComponent(listener);
            var ppcType = PixelPerfectType();
            pixelPerfect = ppcType != null;
            if (ppcType != null)
            {
                var ppc = go.AddComponent(ppcType);
                SetProp(ppc, "assetsPPU", Mathf.Max(1, Mathf.RoundToInt(ppu)));
            }
            Fit(cam, content, ppu, view);
            return cam;
        }

        /// <summary>URP's PixelPerfectCamera, else the 2D Pixel Perfect package's one, else null (plain orthographic).</summary>
        public static Type PixelPerfectType() => Type.GetType(PixelPerfectTypeUrp) ?? Type.GetType(PixelPerfectTypeLegacy);

        public static Behaviour PixelPerfect(Camera cam)
        {
            var t = PixelPerfectType();
            return t != null ? cam.GetComponent(t) as Behaviour : null;
        }

        static void SetProp(Component c, string name, int value)
        {
            var p = c.GetType().GetProperty(name, BindingFlags.Public | BindingFlags.Instance);
            if (p != null && p.CanWrite) p.SetValue(c, value);
        }

        public static int GetProp(Component c, string name, int fallback)
        {
            var p = c.GetType().GetProperty(name, BindingFlags.Public | BindingFlags.Instance);
            return p != null && p.CanRead && p.GetValue(c) is int v ? v : fallback;
        }

        /// <summary>The main Game view size in pixels, else the camera's pixel size, else 1920x1080.</summary>
        public static Vector2 ViewSize(Camera cam)
        {
            var s = Handles.GetMainGameViewSize();
            if (s.x >= 1 && s.y >= 1) return s;
            if (cam != null && cam.pixelWidth > 1 && cam.pixelHeight > 1) return new Vector2(cam.pixelWidth, cam.pixelHeight);
            return DefaultView;
        }

        /// <summary>
        /// Centres the camera on <paramref name="content"/> and fits both dimensions for <paramref name="view"/> with a
        /// small margin. Pixel perfect camera: reference resolution = content pixels, so it picks the largest integer
        /// zoom that fits; when even 1x does not fit, it is disabled and the plain orthographic size scales down.
        /// Returns the integer zoom (0 = scaled down).
        /// </summary>
        public static int Fit(Camera cam, Bounds content, float ppu, Vector2 view)
        {
            cam.transform.position = new Vector3(content.center.x, content.center.y, -10);
            var px = PixelsAt1x(content.size, ppu);
            cam.orthographicSize = Mathf.Max(px.y / (2 * ppu), px.x / (2 * ppu) * view.y / view.x, 1 / ppu);
            int refX = Mathf.CeilToInt(px.x), refY = Mathf.CeilToInt(px.y);
            int zoom = Mathf.FloorToInt(Mathf.Min(view.x / refX, view.y / refY));
            var ppc = PixelPerfect(cam);
            if (ppc != null)
            {
                SetProp(ppc, "refResolutionX", Mathf.Max(2, refX));
                SetProp(ppc, "refResolutionY", Mathf.Max(2, refY));
                ppc.enabled = zoom >= 1;
            }
            return zoom;
        }

        public static Camera FindShowcaseCamera()
        {
            for (int i = 0; i < SceneManager.sceneCount; i++)
            {
                var s = SceneManager.GetSceneAt(i);
                if (!s.isLoaded) continue;
                foreach (var go in s.GetRootGameObjects())
                    if (go.name == RootName)
                    {
                        var t = go.transform.Find(CameraName);
                        if (t != null && t.TryGetComponent<Camera>(out var cam)) return cam;
                    }
            }
            return null;
        }

        /// <summary>
        /// Sets an integer zoom: N screen pixels per sprite pixel in the main Game view. Pixel perfect camera: reference
        /// resolution = Game view / N; plain camera: orthographic size from the reference PPU. Centres on the selected
        /// showcase object, if any. Parts of the grid may be outside the view (use Fit to View to see all of it).
        /// </summary>
        public static void Zoom(int n)
        {
            var cam = FindShowcaseCamera();
            if (cam == null) return;
            var view = ViewSize(cam);
            var ppc = PixelPerfect(cam);
            Undo.RecordObject(cam, "PXA Showcase Zoom");
            Undo.RecordObject(cam.transform, "PXA Showcase Zoom");
            if (ppc != null)
            {
                Undo.RecordObject(ppc, "PXA Showcase Zoom");
                SetProp(ppc, "refResolutionX", Mathf.Max(2, Mathf.FloorToInt(view.x / n)));
                SetProp(ppc, "refResolutionY", Mathf.Max(2, Mathf.FloorToInt(view.y / n)));
                ppc.enabled = true;
            }
            float ppu = ppc != null ? GetProp(ppc, "assetsPPU", 0) : 0;
            if (ppu <= 0) ppu = SceneReferencePpu(cam.transform.parent);
            cam.orthographicSize = view.y / (2 * ppu * n);
            var sel = Selection.activeTransform;
            if (sel != null && sel.IsChildOf(cam.transform.parent) && sel != cam.transform)
                cam.transform.position = new Vector3(sel.position.x, sel.position.y, cam.transform.position.z);
            MarkDirty(cam);
        }

        /// <summary>
        /// After a Game view resize. Edit mode, saved showcase scene: rebuilds it, so the layout is planned again for
        /// the new size (re-wrapping when needed), and saves it. Play mode: fits the camera to the existing grid.
        /// </summary>
        public static void FitToView()
        {
            var cam = FindShowcaseCamera();
            if (cam == null) return;
            var scene = cam.gameObject.scene;
            if (!EditorApplication.isPlayingOrWillChangePlaymode && !string.IsNullOrEmpty(scene.path))
            {
                CreateOrRebuild(scene.path, PxaMenu.FindSheets());
                return;
            }
            var root = cam.transform.parent;
            Bounds? b = null;
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                if (r is SpriteRenderer sr && sr.sprite == null) continue;
                if (b == null) b = r.bounds;
                else { var v = b.Value; v.Encapsulate(r.bounds); b = v; }
            }
            if (b == null) return;
            var ppc = PixelPerfect(cam);
            Undo.RecordObject(cam, "PXA Showcase Fit to View");
            Undo.RecordObject(cam.transform, "PXA Showcase Fit to View");
            if (ppc != null) Undo.RecordObject(ppc, "PXA Showcase Fit to View");
            float ppu = ppc != null ? GetProp(ppc, "assetsPPU", 0) : 0;
            if (ppu <= 0) ppu = SceneReferencePpu(root);
            if (Fit(cam, b.Value, ppu, ViewSize(cam)) == 0)
                Debug.Log("[PXA] Showcase: the grid does not fit this view at 1x; it is scaled down. " +
                          "Use PXA > Showcase Fit to View in Edit mode to re-wrap the grid for this view.");
            MarkDirty(cam);
        }

        static float SceneReferencePpu(Transform root)
        {
            var count = new Dictionary<float, int>();
            foreach (var a in root.GetComponentsInChildren<Animator>(true))
                foreach (var sr in a.GetComponentsInChildren<SpriteRenderer>(true))
                    if (sr.sprite != null) count[sr.sprite.pixelsPerUnit] = (count.TryGetValue(sr.sprite.pixelsPerUnit, out var n) ? n : 0) + 1;
            float best = 0; int bestN = 0;
            foreach (var kv in count)
                if (kv.Value > bestN || (kv.Value == bestN && kv.Key > best)) { best = kv.Key; bestN = kv.Value; }
            return best > 0 ? best : Mathf.Max(1, PxaSettings.instance.defaultPixelsPerUnit);
        }

        static void MarkDirty(Camera cam)
        {
            EditorUtility.SetDirty(cam);
            if (!EditorApplication.isPlaying && cam.gameObject.scene.IsValid()) EditorSceneManager.MarkSceneDirty(cam.gameObject.scene);
        }

        static void FrameSceneView(GameObject root)
        {
            var sv = SceneView.lastActiveSceneView;
            if (sv == null || root == null) return;
            Bounds? b = null;
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                if (b == null) b = r.bounds;
                else { var v = b.Value; v.Encapsulate(r.bounds); b = v; }
            }
            if (b != null) sv.Frame(b.Value, false);
        }
    }
}
