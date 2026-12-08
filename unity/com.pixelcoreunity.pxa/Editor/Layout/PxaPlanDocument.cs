using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// A scene's plan.json for the layout editor (F20, D-32): the placeable items (shape boxes and outlines, lamp
    /// lights) in whole scene pixels, and a writer that changes only the number tokens of what moved. Every other byte
    /// of the file stays as it was (formatting, key order, other values), and a value whose pixel did not change keeps
    /// its original text, so moving something back gives the original file.
    /// </summary>
    public sealed class PxaPlanDocument
    {
        public enum ItemKind { Box, Ellipse, Outline, Point }

        /// <summary>A number in the file: its place (for the writer) and its value.</summary>
        public struct Token
        {
            public int Start, Length;
            public double Value;
        }

        public sealed class Item
        {
            public string Id, Plane;
            public ItemKind Kind;
            /// <summary>Box / Ellipse: x, y, w, h (normalized). Point: x, y. Outline: x0, y0, x1, y1, …</summary>
            public Token[] Tokens;
            /// <summary>Regions (plan.regions) that carry this shape's box (same shape id, same numbers): kept in step.</summary>
            public readonly List<Token[]> Mirrors = new List<Token[]>();

            /// <summary>Box / Ellipse / Point in scene px as the page rounds them (Math.round of value × size).</summary>
            public PxRect PxBox(int w, int h) => Kind == ItemKind.Point
                ? new PxRect(JsRound(Tokens[0].Value * w), JsRound(Tokens[1].Value * h), 0, 0)
                : Kind == ItemKind.Outline ? OutlineBounds(w, h)
                : new PxRect(JsRound(Tokens[0].Value * w), JsRound(Tokens[1].Value * h), JsRound(Tokens[2].Value * w), JsRound(Tokens[3].Value * h));

            PxRect OutlineBounds(int w, int h)
            {
                double x0 = double.MaxValue, y0 = double.MaxValue, x1 = double.MinValue, y1 = double.MinValue;
                for (int i = 0; i + 1 < Tokens.Length; i += 2)
                {
                    double x = Tokens[i].Value * w, y = Tokens[i + 1].Value * h;
                    x0 = Math.Min(x0, x); y0 = Math.Min(y0, y); x1 = Math.Max(x1, x); y1 = Math.Max(y1, y);
                }
                int ix = (int)Math.Floor(x0), iy = (int)Math.Floor(y0);
                return new PxRect(ix, iy, (int)Math.Ceiling(x1) - ix, (int)Math.Ceiling(y1) - iy);
            }

            /// <summary>Outline points in scene px (not rounded).</summary>
            public List<UnityEngine.Vector2> PxPoints(int w, int h)
            {
                var p = new List<UnityEngine.Vector2>();
                for (int i = 0; i + 1 < Tokens.Length; i += 2) p.Add(new UnityEngine.Vector2((float)(Tokens[i].Value * w), (float)(Tokens[i + 1].Value * h)));
                return p;
            }
        }

        /// <summary>An edit of one item, in whole scene px relative to the file: a move, and for a box a new size.</summary>
        [Serializable]
        public struct Edit
        {
            public string Id;
            public int Dx, Dy;
            public int W, H;   // new size in px; 0 = unchanged
            public bool IsEmpty => Dx == 0 && Dy == 0 && W == 0 && H == 0;
        }

        public string Text { get; private set; }
        public int Width { get; private set; }
        public int Height { get; private set; }
        public readonly List<Item> Items = new List<Item>();

        /// <summary>
        /// The size px are measured in: the scene's size (the page multiplies the plan's fractions by its own width and
        /// height), when plan.json's <c>size</c> says otherwise.
        /// </summary>
        public void UseSize(int width, int height)
        {
            if (width <= 0 || height <= 0) throw new ArgumentOutOfRangeException(nameof(width));
            Width = width;
            Height = height;
        }

        public Item Find(string id)
        {
            foreach (var it in Items) if (it.Id == id) return it;
            return null;
        }

        // ---- reading ------------------------------------------------------------------------------------------------

        sealed class Node
        {
            public char Kind;   // o, a, n, s, b, z
            public Dictionary<string, Node> Obj;
            public List<Node> Arr;
            public Token Num;
            public string Str;
        }

        /// <summary>Reads plan.json text. Throws <see cref="FormatException"/> when it is not a plan the editor understands.</summary>
        public static PxaPlanDocument Parse(string text)
        {
            if (text == null) throw new FormatException("no text");
            int pos = 0;
            var root = Value(text, ref pos, 0);
            SkipWs(text, ref pos);
            if (pos != text.Length) throw new FormatException($"unexpected text at {pos}");
            if (root.Kind != 'o') throw new FormatException("plan.json is not an object");
            var d = new PxaPlanDocument { Text = text };
            if (!root.Obj.TryGetValue("size", out var size) || size.Kind != 'a' || size.Arr.Count != 2 || size.Arr[0].Kind != 'n' || size.Arr[1].Kind != 'n')
                throw new FormatException("plan.json has no size [w, h]");
            d.Width = (int)size.Arr[0].Num.Value;
            d.Height = (int)size.Arr[1].Num.Value;
            if (d.Width <= 0 || d.Height <= 0) throw new FormatException("plan.json size must be positive");

            if (root.Obj.TryGetValue("shapes", out var shapes) && shapes.Kind == 'a')
                foreach (var s in shapes.Arr)
                {
                    if (s.Kind != 'o' || !s.Obj.TryGetValue("id", out var id) || id.Kind != 's' || !s.Obj.TryGetValue("shape", out var sh) || sh.Kind != 'o') continue;
                    var it = new Item { Id = id.Str, Plane = s.Obj.TryGetValue("plane", out var pl) && pl.Kind == 's' ? pl.Str : null };
                    if (sh.Obj.TryGetValue("box", out var box) && Numbers(box, 4, out var t))
                    {
                        it.Kind = sh.Obj.TryGetValue("kind", out var k) && k.Kind == 's' && k.Str == "ellipse" ? ItemKind.Ellipse : ItemKind.Box;
                        it.Tokens = t;
                    }
                    else if (sh.Obj.TryGetValue("outline", out var ol) && ol.Kind == 'a' && ol.Arr.Count > 0)
                    {
                        var pts = new List<Token>();
                        bool ok = true;
                        foreach (var p in ol.Arr) { if (Numbers(p, 2, out var pt)) pts.AddRange(pt); else { ok = false; break; } }
                        if (!ok) continue;
                        it.Kind = ItemKind.Outline;
                        it.Tokens = pts.ToArray();
                    }
                    else continue;
                    d.Items.Add(it);
                }

            if (root.Obj.TryGetValue("light", out var light) && light.Kind == 'o' && light.Obj.TryGetValue("lamps", out var lamps) && lamps.Kind == 'a')
                for (int i = 0; i < lamps.Arr.Count; i++)
                {
                    var l = lamps.Arr[i];
                    if (l.Kind != 'o' || !l.Obj.TryGetValue("x", out var x) || x.Kind != 'n' || !l.Obj.TryGetValue("y", out var y) || y.Kind != 'n') continue;
                    d.Items.Add(new Item
                    {
                        Id = LampId(i), Kind = ItemKind.Point, Tokens = new[] { x.Num, y.Num },
                        Plane = l.Obj.TryGetValue("plane", out var pl) && pl.Kind == 's' ? pl.Str : null,
                    });
                }

            if (root.Obj.TryGetValue("regions", out var regions) && regions.Kind == 'a')
                foreach (var r in regions.Arr)
                {
                    if (r.Kind != 'o' || !r.Obj.TryGetValue("shape", out var rs) || rs.Kind != 's' || !r.Obj.TryGetValue("box", out var rb) || !Numbers(rb, 4, out var t)) continue;
                    var it = d.Find(rs.Str);
                    if (it == null || (it.Kind != ItemKind.Box && it.Kind != ItemKind.Ellipse)) continue;
                    bool same = true;
                    for (int k = 0; k < 4; k++) same &= t[k].Value == it.Tokens[k].Value;
                    if (same) it.Mirrors.Add(t);
                }
            return d;
        }

        public static string LampId(int index) => "light.lamps." + index.ToString(CultureInfo.InvariantCulture);

        static bool Numbers(Node n, int count, out Token[] t)
        {
            t = null;
            if (n.Kind != 'a' || n.Arr.Count != count) return false;
            t = new Token[count];
            for (int i = 0; i < count; i++) { if (n.Arr[i].Kind != 'n') return false; t[i] = n.Arr[i].Num; }
            return true;
        }

        static void SkipWs(string s, ref int p)
        {
            while (p < s.Length && (s[p] == ' ' || s[p] == '\t' || s[p] == '\n' || s[p] == '\r' || s[p] == '﻿')) p++;
        }

        static Node Value(string s, ref int p, int depth)
        {
            if (depth > 64) throw new FormatException("nested too deep");
            SkipWs(s, ref p);
            if (p >= s.Length) throw new FormatException("unexpected end");
            char c = s[p];
            if (c == '{')
            {
                p++;
                var n = new Node { Kind = 'o', Obj = new Dictionary<string, Node>(StringComparer.Ordinal) };
                SkipWs(s, ref p);
                if (p < s.Length && s[p] == '}') { p++; return n; }
                while (true)
                {
                    SkipWs(s, ref p);
                    var key = Str(s, ref p);
                    SkipWs(s, ref p);
                    Expect(s, ref p, ':');
                    n.Obj[key] = Value(s, ref p, depth + 1);
                    SkipWs(s, ref p);
                    if (p < s.Length && s[p] == ',') { p++; continue; }
                    Expect(s, ref p, '}');
                    return n;
                }
            }
            if (c == '[')
            {
                p++;
                var n = new Node { Kind = 'a', Arr = new List<Node>() };
                SkipWs(s, ref p);
                if (p < s.Length && s[p] == ']') { p++; return n; }
                while (true)
                {
                    n.Arr.Add(Value(s, ref p, depth + 1));
                    SkipWs(s, ref p);
                    if (p < s.Length && s[p] == ',') { p++; continue; }
                    Expect(s, ref p, ']');
                    return n;
                }
            }
            if (c == '"') return new Node { Kind = 's', Str = Str(s, ref p) };
            if (c == 't' || c == 'f' || c == 'n')
            {
                foreach (var w in new[] { "true", "false", "null" })
                    if (string.CompareOrdinal(s, p, w, 0, w.Length) == 0) { p += w.Length; return new Node { Kind = w == "null" ? 'z' : 'b' }; }
                throw new FormatException($"unexpected text at {p}");
            }
            int start = p;
            if (s[p] == '-') p++;
            while (p < s.Length && (char.IsDigit(s[p]) || s[p] == '.' || s[p] == 'e' || s[p] == 'E' || s[p] == '+' || s[p] == '-')) p++;
            if (p == start || !double.TryParse(s.Substring(start, p - start), NumberStyles.Float, CultureInfo.InvariantCulture, out var v))
                throw new FormatException($"bad number at {start}");
            return new Node { Kind = 'n', Num = new Token { Start = start, Length = p - start, Value = v } };
        }

        static void Expect(string s, ref int p, char c)
        {
            if (p >= s.Length || s[p] != c) throw new FormatException($"expected '{c}' at {p}");
            p++;
        }

        static string Str(string s, ref int p)
        {
            Expect(s, ref p, '"');
            var sb = new StringBuilder();
            while (p < s.Length && s[p] != '"')
            {
                if (s[p] == '\\' && p + 1 < s.Length)
                {
                    char e = s[p + 1];
                    if (e == 'u' && p + 5 < s.Length) { sb.Append((char)int.Parse(s.Substring(p + 2, 4), NumberStyles.HexNumber)); p += 6; continue; }
                    sb.Append(e == 'n' ? '\n' : e == 't' ? '\t' : e == 'r' ? '\r' : e == 'b' ? '\b' : e == 'f' ? '\f' : e);
                    p += 2;
                    continue;
                }
                sb.Append(s[p++]);
            }
            Expect(s, ref p, '"');
            return sb.ToString();
        }

        // ---- writing ------------------------------------------------------------------------------------------------

        /// <summary>JavaScript Math.round (halves up), as the scene page rounds normalized values to px.</summary>
        public static int JsRound(double v) => (int)Math.Floor(v + 0.5);

        /// <summary>
        /// The shortest decimal (normalized to <paramref name="size"/>) that the page rounds to <paramref name="px"/>:
        /// the nearest value with 1, 2, … decimals whose Math.round(value × size) is px.
        /// </summary>
        public static string FormatPx(int px, int size)
        {
            for (int dec = 1; dec <= 12; dec++)
            {
                double v = Math.Round((double)px / size, dec, MidpointRounding.AwayFromZero);
                if (JsRound(v * size) == px) return PxaJson.FormatNumber(v);
            }
            return PxaJson.FormatNumber((double)px / size);
        }

        /// <summary>The shortest decimal whose value × size is <paramref name="px"/> (an outline point, not rounded by the page).</summary>
        public static string FormatExact(double px, int size)
        {
            for (int dec = 1; dec <= 12; dec++)
            {
                double v = Math.Round(px / size, dec, MidpointRounding.AwayFromZero);
                if (Math.Abs(v * size - px) < 1e-6) return PxaJson.FormatNumber(v);
            }
            return PxaJson.FormatNumber(px / size);
        }

        /// <summary>
        /// The file with <paramref name="edits"/> applied: only the number tokens of the edited items (and their mirror
        /// regions) change; a token whose px stays the same keeps its text. No edits = the same text.
        /// <paramref name="baseline"/> (optional): an earlier version of the file (the one before the first Apply); a
        /// value that comes back to that version's pixel gets that version's text again, so moving something back over
        /// several Applies still gives the original bytes.
        /// </summary>
        public string Write(IEnumerable<Edit> edits, PxaPlanDocument baseline = null)
        {
            var repl = new SortedDictionary<int, (int len, string text)>();
            if (baseline != null && (baseline.Width != Width || baseline.Height != Height)) baseline = null;
            foreach (var e in edits)
            {
                if (e.IsEmpty) continue;
                var it = Find(e.Id);
                if (it == null) throw new ArgumentException($"no item '{e.Id}' in plan.json");
                var bit = baseline?.Find(e.Id);
                if (bit != null && (bit.Kind != it.Kind || bit.Tokens.Length != it.Tokens.Length || bit.Mirrors.Count != it.Mirrors.Count)) bit = null;
                var w = new Writer { Repl = repl, Base = bit != null ? baseline.Text : null };
                switch (it.Kind)
                {
                    case ItemKind.Point:
                        w.Px(it.Tokens[0], bit?.Tokens[0], Width, e.Dx);
                        w.Px(it.Tokens[1], bit?.Tokens[1], Height, e.Dy);
                        break;
                    case ItemKind.Outline:
                        {
                            var b = it.PxBox(Width, Height);
                            double sx = e.W > 0 && b.width > 0 ? (double)e.W / b.width : 1, sy = e.H > 0 && b.height > 0 ? (double)e.H / b.height : 1;
                            for (int i = 0; i + 1 < it.Tokens.Length; i += 2)
                            {
                                w.Exact(it.Tokens[i], bit?.Tokens[i], Width, b.x + (it.Tokens[i].Value * Width - b.x) * sx + e.Dx);
                                w.Exact(it.Tokens[i + 1], bit?.Tokens[i + 1], Height, b.y + (it.Tokens[i + 1].Value * Height - b.y) * sy + e.Dy);
                            }
                            break;
                        }
                    default:
                        for (int m = -1; m < it.Mirrors.Count; m++)
                        {
                            var t = m < 0 ? it.Tokens : it.Mirrors[m];
                            var bt = bit == null ? null : m < 0 ? bit.Tokens : bit.Mirrors[m];
                            w.Px(t[0], bt?[0], Width, e.Dx);
                            w.Px(t[1], bt?[1], Height, e.Dy);
                            if (e.W > 0) w.Set(t[2], bt?[2], Width, e.W);
                            if (e.H > 0) w.Set(t[3], bt?[3], Height, e.H);
                        }
                        break;
                }
            }
            if (repl.Count == 0) return Text;
            var sb = new StringBuilder(Text.Length + 64);
            int at = 0;
            foreach (var kv in repl)
            {
                sb.Append(Text, at, kv.Key - at).Append(kv.Value.text);
                at = kv.Key + kv.Value.len;
            }
            sb.Append(Text, at, Text.Length - at);
            return sb.ToString();
        }

        sealed class Writer
        {
            public SortedDictionary<int, (int, string)> Repl;
            public string Base;   // the baseline file's text, or null

            public void Px(Token t, Token? b, int size, int delta)
            {
                if (delta != 0) Set(t, b, size, JsRound(t.Value * size) + delta);
            }

            public void Set(Token t, Token? b, int size, int px)
            {
                if (px == JsRound(t.Value * size)) return;   // same pixel: the text stays
                Repl[t.Start] = (t.Length, b.HasValue && Base != null && JsRound(b.Value.Value * size) == px ? Base.Substring(b.Value.Start, b.Value.Length) : FormatPx(px, size));
            }

            public void Exact(Token t, Token? b, int size, double px)
            {
                if (Math.Abs(px - t.Value * size) < 1e-6) return;
                Repl[t.Start] = (t.Length, b.HasValue && Base != null && Math.Abs(b.Value.Value * size - px) < 1e-6 ? Base.Substring(b.Value.Start, b.Value.Length) : FormatExact(px, size));
            }
        }
    }

    /// <summary>A whole-number rectangle (scene px, top-left origin).</summary>
    public struct PxRect
    {
        public int x, y, width, height;
        public PxRect(int x, int y, int w, int h) { this.x = x; this.y = y; width = w; height = h; }
        public override string ToString() => $"({x}, {y}, {width}×{height})";
    }
}
