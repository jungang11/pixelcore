using System;
using System.Collections.Generic;
using System.Globalization;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;

namespace PixelcoreUnity.Pxa.Editor
{
    public sealed class PxaJsonException : Exception
    {
        public PxaJsonException(string message) : base(message) { }
    }

    /// <summary>
    /// Minimal JSON reader plus the canonical "compact JSON" writer of the manifest contract (05 §1, E-23):
    /// keys sorted by UTF-16 code units, no whitespace, strings and numbers as ECMAScript JSON.stringify writes them,
    /// -0 → 0. Values: Dictionary&lt;string, object&gt;, List&lt;object&gt;, string, double, bool, null.
    /// </summary>
    public static class PxaJson
    {
        const int MaxDepth = 64;

        public static object Parse(string text)
        {
            if (text == null) throw new PxaJsonException("no text");
            var p = new Parser(text);
            p.SkipWs();
            var v = p.Value(0);
            p.SkipWs();
            if (p.Pos != text.Length) throw p.Error("unexpected text after the JSON value");
            return v;
        }

        public static string Compact(object v)
        {
            var sb = new StringBuilder(1024);
            Write(sb, v);
            return sb.ToString();
        }

        /// <summary>"sha256:" + hex(sha256(UTF-8(compact JSON))) — the jsonHash of the CLI.</summary>
        public static string Hash(object v) => "sha256:" + Sha256Hex(Encoding.UTF8.GetBytes(Compact(v)));

        public static string Sha256Hex(byte[] bytes)
        {
            using (var sha = SHA256.Create()) return Hex(sha.ComputeHash(bytes));
        }

        public static string Hex(byte[] h)
        {
            var c = new char[h.Length * 2];
            const string digits = "0123456789abcdef";
            for (int i = 0; i < h.Length; i++) { c[2 * i] = digits[h[i] >> 4]; c[2 * i + 1] = digits[h[i] & 15]; }
            return new string(c);
        }

        static void Write(StringBuilder sb, object v)
        {
            switch (v)
            {
                case null: sb.Append("null"); return;
                case bool b: sb.Append(b ? "true" : "false"); return;
                case string s: WriteString(sb, s); return;
                case double d: sb.Append(FormatNumber(d)); return;
                case int i: sb.Append(FormatNumber(i)); return;
                case long l: sb.Append(FormatNumber(l)); return;
                case float f: sb.Append(FormatNumber(f)); return;
                case Dictionary<string, object> o:
                {
                    var keys = new List<string>(o.Keys);
                    keys.Sort(string.CompareOrdinal);   // UTF-16 code unit order, as JS Array.prototype.sort
                    sb.Append('{');
                    for (int k = 0; k < keys.Count; k++)
                    {
                        if (k > 0) sb.Append(',');
                        WriteString(sb, keys[k]);
                        sb.Append(':');
                        Write(sb, o[keys[k]]);
                    }
                    sb.Append('}');
                    return;
                }
                case List<object> a:
                    sb.Append('[');
                    for (int k = 0; k < a.Count; k++) { if (k > 0) sb.Append(','); Write(sb, a[k]); }
                    sb.Append(']');
                    return;
                default: throw new PxaJsonException("unsupported value type " + v.GetType().Name);
            }
        }

        static void WriteString(StringBuilder sb, string s)
        {
            sb.Append('"');
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        bool lone = char.IsHighSurrogate(c) ? !(i + 1 < s.Length && char.IsLowSurrogate(s[i + 1]))
                            : char.IsLowSurrogate(c) && !(i > 0 && char.IsHighSurrogate(s[i - 1]));
                        if (c < 0x20 || lone) sb.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                        else sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
        }

        /// <summary>
        /// ECMAScript Number::toString, as JSON.stringify writes numbers: the fewest digits that read back as the same
        /// double; among equally short candidates the one closest to the exact value, ties to the even digit string.
        /// Exact (BigInteger) so it does not depend on the runtime's own double formatting.
        /// </summary>
        public static string FormatNumber(double d)
        {
            if (double.IsNaN(d) || double.IsInfinity(d)) throw new PxaJsonException("NaN or Infinity is not valid JSON");
            if (d == 0) return "0";                                           // also -0
            if (Math.Abs(d) < 1e15 && d == Math.Floor(d)) return ((long)d).ToString(CultureInfo.InvariantCulture);

            bool neg = d < 0;
            ShortestDigits(Math.Abs(d), out var digits, out int q);
            string mant = digits.ToString(CultureInfo.InvariantCulture);
            int k = mant.Length, n = q + k;
            var sb = new StringBuilder(32);
            if (neg) sb.Append('-');
            if (k <= n && n <= 21) { sb.Append(mant).Append('0', n - k); }
            else if (0 < n && n <= 21) { sb.Append(mant, 0, n).Append('.').Append(mant, n, k - n); }
            else if (-6 < n && n <= 0) { sb.Append("0.").Append('0', -n).Append(mant); }
            else
            {
                sb.Append(mant[0]);
                if (k > 1) sb.Append('.').Append(mant, 1, k - 1);
                sb.Append('e').Append(n - 1 >= 0 ? '+' : '-').Append(Math.Abs(n - 1).ToString(CultureInfo.InvariantCulture));
            }
            return sb.ToString();
        }

        /// <summary>v (finite, &gt; 0) ≈ c × 10^q with the fewest digits in c (trailing zeros removed).</summary>
        static void ShortestDigits(double v, out BigInteger c, out int q)
        {
            long bits = BitConverter.DoubleToInt64Bits(v);
            int be = (int)((bits >> 52) & 0x7FF);
            long frac = bits & 0xFFFFFFFFFFFFFL;
            long f = be == 0 ? frac : frac | (1L << 52);
            int e = be == 0 ? -1074 : be - 1075;
            // Everything × 2^(e−2): value N, rounding interval [N − gl, N + 2] (narrower below a power of two).
            // Interval ends read back as this double only when f is even (round half to even).
            var N = new BigInteger(f) * 4;
            int s2 = e - 2;
            var lo = N - (frac == 0 && be > 1 ? 1 : 2);
            var hi = N + 2;
            bool inclusive = (f & 1) == 0;

            int k10 = (int)Math.Floor(Math.Log10(v));
            while (Cmp(BigInteger.One, k10, N, s2) > 0) k10--;        // 10^k10 <= v
            while (Cmp(BigInteger.One, k10 + 1, N, s2) <= 0) k10++;   // v < 10^(k10+1)

            for (int p = 1; p <= 17; p++)
            {
                int qq = k10 - p + 1;
                var A = N * Pow2(Math.Max(s2, 0)) * Pow10(Math.Max(-qq, 0));
                var B = Pow2(Math.Max(-s2, 0)) * Pow10(Math.Max(qq, 0));
                var fl = BigInteger.DivRem(A, B, out var rem);
                bool okFl = InRange(fl, qq, lo, hi, s2, inclusive);
                bool okCe = !rem.IsZero && InRange(fl + 1, qq, lo, hi, s2, inclusive);
                if (!okFl && !okCe) continue;
                BigInteger pick;
                if (okFl && okCe)
                {
                    int cmp = (rem * 2).CompareTo(B);                      // distance below vs above
                    pick = cmp < 0 ? fl : cmp > 0 ? fl + 1 : (fl.IsEven ? fl : fl + 1);
                }
                else pick = okFl ? fl : fl + 1;
                while (!pick.IsZero && (pick % 10).IsZero) { pick /= 10; qq++; }
                c = pick;
                q = qq;
                return;
            }
            throw new PxaJsonException("number formatting failed");   // unreachable: 17 digits always round-trip
        }

        static bool InRange(BigInteger c, int q, BigInteger lo, BigInteger hi, int s2, bool inclusive)
        {
            int a = Cmp(c, q, lo, s2), b = Cmp(c, q, hi, s2);
            return inclusive ? a >= 0 && b <= 0 : a > 0 && b < 0;
        }

        /// <summary>Compares c × 10^q with n × 2^s2 exactly.</summary>
        static int Cmp(BigInteger c, int q, BigInteger n, int s2)
        {
            var x = c * Pow10(Math.Max(q, 0)) * Pow2(Math.Max(-s2, 0));
            var y = n * Pow2(Math.Max(s2, 0)) * Pow10(Math.Max(-q, 0));
            return x.CompareTo(y);
        }

        static BigInteger Pow10(int k) => BigInteger.Pow(10, k);
        static BigInteger Pow2(int k) => BigInteger.One << k;

        sealed class Parser
        {
            readonly string t;
            public int Pos;
            public Parser(string text) { t = text; Pos = text.Length > 0 && text[0] == '﻿' ? 1 : 0; }

            public PxaJsonException Error(string msg)
            {
                int line = 1, col = 1;
                for (int i = 0; i < Pos && i < t.Length; i++) { if (t[i] == '\n') { line++; col = 1; } else col++; }
                return new PxaJsonException($"{msg} (line {line}, column {col})");
            }

            public void SkipWs()
            {
                while (Pos < t.Length)
                {
                    char c = t[Pos];
                    if (c == ' ' || c == '\t' || c == '\n' || c == '\r') Pos++;
                    else break;
                }
            }

            public object Value(int depth)
            {
                if (depth > MaxDepth) throw Error("nesting too deep");
                if (Pos >= t.Length) throw Error("unexpected end of JSON");
                char c = t[Pos];
                switch (c)
                {
                    case '{': return Obj(depth);
                    case '[': return Arr(depth);
                    case '"': return Str();
                    case 't': Lit("true"); return true;
                    case 'f': Lit("false"); return false;
                    case 'n': Lit("null"); return null;
                    default:
                        if (c == '-' || (c >= '0' && c <= '9')) return Num();
                        throw Error($"unexpected character '{c}'");
                }
            }

            void Lit(string w)
            {
                if (string.CompareOrdinal(t, Pos, w, 0, w.Length) != 0) throw Error("invalid literal");
                Pos += w.Length;
            }

            Dictionary<string, object> Obj(int depth)
            {
                var o = new Dictionary<string, object>();
                Pos++;
                SkipWs();
                if (Pos < t.Length && t[Pos] == '}') { Pos++; return o; }
                while (true)
                {
                    SkipWs();
                    if (Pos >= t.Length || t[Pos] != '"') throw Error("expected a string key");
                    var key = Str();
                    SkipWs();
                    if (Pos >= t.Length || t[Pos] != ':') throw Error("expected ':'");
                    Pos++;
                    SkipWs();
                    o[key] = Value(depth + 1);   // duplicate key: last wins, as JSON.parse
                    SkipWs();
                    if (Pos < t.Length && t[Pos] == ',') { Pos++; continue; }
                    if (Pos < t.Length && t[Pos] == '}') { Pos++; return o; }
                    throw Error("expected ',' or '}'");
                }
            }

            List<object> Arr(int depth)
            {
                var a = new List<object>();
                Pos++;
                SkipWs();
                if (Pos < t.Length && t[Pos] == ']') { Pos++; return a; }
                while (true)
                {
                    SkipWs();
                    a.Add(Value(depth + 1));
                    SkipWs();
                    if (Pos < t.Length && t[Pos] == ',') { Pos++; continue; }
                    if (Pos < t.Length && t[Pos] == ']') { Pos++; return a; }
                    throw Error("expected ',' or ']'");
                }
            }

            string Str()
            {
                Pos++;   // opening quote
                StringBuilder sb = null;
                int start = Pos;
                while (true)
                {
                    if (Pos >= t.Length) throw Error("unterminated string");
                    char c = t[Pos];
                    if (c == '"')
                    {
                        string s = sb == null ? t.Substring(start, Pos - start) : sb.Append(t, start, Pos - start).ToString();
                        Pos++;
                        return s;
                    }
                    if (c < 0x20) throw Error("control character in string");
                    if (c != '\\') { Pos++; continue; }
                    if (sb == null) sb = new StringBuilder();
                    sb.Append(t, start, Pos - start);
                    if (Pos + 1 >= t.Length) throw Error("unterminated escape");
                    char e = t[Pos + 1];
                    Pos += 2;
                    switch (e)
                    {
                        case '"': sb.Append('"'); break;
                        case '\\': sb.Append('\\'); break;
                        case '/': sb.Append('/'); break;
                        case 'b': sb.Append('\b'); break;
                        case 'f': sb.Append('\f'); break;
                        case 'n': sb.Append('\n'); break;
                        case 'r': sb.Append('\r'); break;
                        case 't': sb.Append('\t'); break;
                        case 'u':
                            if (Pos + 4 > t.Length || !int.TryParse(t.Substring(Pos, 4), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out int u))
                                throw Error("invalid \\u escape");
                            sb.Append((char)u);
                            Pos += 4;
                            break;
                        default: throw Error("invalid escape");
                    }
                    start = Pos;
                }
            }

            static bool IsDigit(char c) => c >= '0' && c <= '9';

            double Num()
            {
                int s = Pos;
                if (t[Pos] == '-') Pos++;
                if (Pos < t.Length && t[Pos] == '0') Pos++;
                else if (Pos < t.Length && t[Pos] >= '1' && t[Pos] <= '9') while (Pos < t.Length && IsDigit(t[Pos])) Pos++;
                else throw Error("invalid number");
                if (Pos < t.Length && t[Pos] == '.')
                {
                    Pos++;
                    if (Pos >= t.Length || !IsDigit(t[Pos])) throw Error("invalid number");
                    while (Pos < t.Length && IsDigit(t[Pos])) Pos++;
                }
                if (Pos < t.Length && (t[Pos] == 'e' || t[Pos] == 'E'))
                {
                    Pos++;
                    if (Pos < t.Length && (t[Pos] == '+' || t[Pos] == '-')) Pos++;
                    if (Pos >= t.Length || !IsDigit(t[Pos])) throw Error("invalid number");
                    while (Pos < t.Length && IsDigit(t[Pos])) Pos++;
                }
                if (!double.TryParse(t.Substring(s, Pos - s), NumberStyles.Float, CultureInfo.InvariantCulture, out double d)
                    || double.IsInfinity(d) || double.IsNaN(d))
                {
                    Pos = s;
                    throw Error("number out of range");
                }
                return d;
            }
        }
    }
}
