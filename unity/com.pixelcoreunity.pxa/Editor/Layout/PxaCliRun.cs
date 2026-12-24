using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using UnityEditor;

namespace PixelcoreUnity.Pxa.Editor
{
    /// <summary>
    /// Runs the pxa CLI in the background (no editor freeze): <c>node &lt;pxa.mjs&gt; …</c> or a <c>pxa</c> command on
    /// PATH, in the workspace folder, with extra environment variables. Output is collected; the result is read on the
    /// main thread through <see cref="Poll"/>. Settings live in EditorPrefs (this machine only, never in the project).
    /// </summary>
    public sealed class PxaCliRun
    {
        public const string PrefNode = "PXA.Cli.Node", PrefScript = "PXA.Cli.Script", PrefEnv = "PXA.Cli.Env";

        Process m_Proc;
        readonly StringBuilder m_Out = new StringBuilder(), m_Err = new StringBuilder();
        readonly object m_Lock = new object();
        public DateTime Started { get; private set; }
        public bool Running => m_Proc != null && !m_Exited;
        volatile bool m_Exited, m_OutDone, m_ErrDone;
        DateTime m_ExitSeen;
        public int ExitCode { get; private set; } = -1;
        public string Stdout { get { lock (m_Lock) return m_Out.ToString(); } }
        public string Stderr { get { lock (m_Lock) return m_Err.ToString(); } }
        public string LastLine { get; private set; } = "";
        public string Command { get; private set; }

        /// <summary>
        /// The pxa.mjs to run: the one set by hand, else the copy inside this package (<c>Tools~</c>, a released package),
        /// else the one of the repository this package is part of; "" = a <c>pxa</c> command on PATH.
        /// </summary>
        public static string Script()
        {
            var set = EditorPrefs.GetString(PrefScript, "");
            if (!string.IsNullOrEmpty(set)) return set;
            var info = UnityEditor.PackageManager.PackageInfo.FindForAssembly(typeof(PxaCliRun).Assembly);
            if (info == null) return "";
            foreach (var rel in new[] { "Tools~/skills/pxa/scripts/pxa.mjs", "../../skills/pxa/scripts/pxa.mjs" })
            {
                var p = Path.GetFullPath(Path.Combine(info.resolvedPath, rel));
                if (File.Exists(p)) return p;
            }
            return "";
        }

        /// <summary>Starts <c>pxa &lt;args&gt;</c> in <paramref name="workDir"/>; false with <paramref name="error"/> when it cannot start.</summary>
        public bool Start(string workDir, IList<string> args, out string error)
        {
            error = null;
            string node = EditorPrefs.GetString(PrefNode, "node"), script = Script();
            var psi = new ProcessStartInfo
            {
                WorkingDirectory = workDir,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8,
            };
            var argText = new StringBuilder();
            if (!string.IsNullOrEmpty(script))
            {
                if (!File.Exists(script)) { error = $"pxa script not found: {script} (PXA Scene Layout > Settings)."; return false; }
                psi.FileName = string.IsNullOrEmpty(node) ? "node" : node;
                argText.Append(Quote(script));
            }
            else if (Environment.OSVersion.Platform == PlatformID.Win32NT)
            {
                psi.FileName = "cmd.exe";
                argText.Append("/d /s /c pxa");
            }
            else psi.FileName = "pxa";
            foreach (var a in args) argText.Append(' ').Append(Quote(a));
            psi.Arguments = argText.ToString();
            foreach (var kv in ParseEnv(EditorPrefs.GetString(PrefEnv, ""))) psi.EnvironmentVariables[kv.Key] = kv.Value;
            Command = psi.FileName + " " + psi.Arguments;
            try
            {
                m_Proc = new Process { StartInfo = psi, EnableRaisingEvents = true };
                // a null line = the end of that stream: the result is read only when both have ended (Mono's
                // WaitForExit does not wait for the async readers)
                m_Proc.OutputDataReceived += (s, e) => { if (e.Data == null) m_OutDone = true; else lock (m_Lock) m_Out.AppendLine(e.Data); };
                m_Proc.ErrorDataReceived += (s, e) => { if (e.Data == null) m_ErrDone = true; else lock (m_Lock) { m_Err.AppendLine(e.Data); LastLine = e.Data; } };
                m_Proc.Exited += (s, e) => { m_Exited = true; };
                if (!m_Proc.Start()) { error = "the process did not start"; m_Proc = null; return false; }
                Started = DateTime.Now;
                m_Proc.BeginOutputReadLine();
                m_Proc.BeginErrorReadLine();
                return true;
            }
            catch (Exception e)
            {
                error = $"could not run {psi.FileName}: {e.Message}. Set Node and the pxa script in PXA Scene Layout > Settings.";
                m_Proc = null;
                return false;
            }
        }

        /// <summary>True once the process has ended and its output is complete (then <see cref="ExitCode"/> is set).</summary>
        public bool Poll()
        {
            if (m_Proc == null) return true;
            if (!m_Exited)
            {
                try { if (!m_Proc.HasExited) return false; } catch (InvalidOperationException) { return false; }
                m_Exited = true;
            }
            if (m_ExitSeen == default) m_ExitSeen = DateTime.Now;
            // both streams closed, or give up waiting after 10 s (a child process kept a pipe open)
            if (!(m_OutDone && m_ErrDone) && (DateTime.Now - m_ExitSeen).TotalSeconds < 10) return false;
            ExitCode = m_Proc.ExitCode;   // no WaitForExit(): it would wait for a pipe a child process still holds
            m_Proc.Dispose();
            m_Proc = null;
            return true;
        }

        public void Kill()
        {
            if (m_Proc == null || m_Exited) return;
            try
            {
                // the whole tree: node, and the browser it started
                if (Environment.OSVersion.Platform == PlatformID.Win32NT)
                    using (var k = Process.Start(new ProcessStartInfo("taskkill", $"/PID {m_Proc.Id} /T /F") { UseShellExecute = false, CreateNoWindow = true })) k?.WaitForExit(5000);
                else m_Proc.Kill();
            }
            catch (Exception) { }
        }

        static string Quote(string a) => a.Length > 0 && a.IndexOfAny(new[] { ' ', '"', '\t' }) < 0 ? a : "\"" + a.Replace("\"", "\\\"") + "\"";

        /// <summary>"KEY=value; KEY2=value" (or one per line) → pairs.</summary>
        public static List<KeyValuePair<string, string>> ParseEnv(string text)
        {
            var r = new List<KeyValuePair<string, string>>();
            foreach (var part in (text ?? "").Split(new[] { ';', '\n', '\r' }, StringSplitOptions.RemoveEmptyEntries))
            {
                int eq = part.IndexOf('=');
                if (eq <= 0) continue;
                r.Add(new KeyValuePair<string, string>(part.Substring(0, eq).Trim(), part.Substring(eq + 1).Trim()));
            }
            return r;
        }
    }
}
