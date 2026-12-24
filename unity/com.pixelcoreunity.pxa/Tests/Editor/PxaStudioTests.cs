using System.IO;
using NUnit.Framework;
using UnityEngine;

namespace PixelcoreUnity.Pxa.Editor.Tests
{
    public sealed class PxaStudioTests
    {
        [Test]
        public void Request_NamesTheGuideTheStyleAndThePeers()
        {
            var have = new[]
            {
                new PxaStudioWindow.Asset { id = "knight", type = "character", style = "adventure_hd" },
                new PxaStudioWindow.Asset { id = "farmer", type = "character", style = "farm" },
                new PxaStudioWindow.Asset { id = "fx_hit", type = "vfx", style = "effects" },
            };
            var t = PxaStudioWindow.NewRequest(" 횃불을 든 병사 ", "character", "adventure_hd", have);
            StringAssert.StartsWith("횃불을 든 병사\n", t);
            StringAssert.Contains("AGENTS.md", t);
            StringAssert.Contains("adventure_hd", t);
            StringAssert.Contains("knight", t);
            StringAssert.DoesNotContain("farmer", t);
            StringAssert.DoesNotContain("fx_hit", t);
            StringAssert.Contains("walk, talk", PxaStudioWindow.ChangeRequest(new PxaStudioWindow.Asset { id = "x", type = "character", animations = new[] { "walk", "talk" } }, "더 크게"));
        }

        [Test]
        public void FindWorkspace_LooksOutsideTheFoldersOfUnity()
        {
            var root = Path.Combine(Path.GetTempPath(), "pxa-studio-" + System.Guid.NewGuid().ToString("N"));
            try
            {
                Directory.CreateDirectory(Path.Combine(root, "Assets/pxa"));
                File.WriteAllText(Path.Combine(root, "Assets/pxa/pxa.project.json"), "{}");
                Assert.IsNull(PxaStudioWindow.FindWorkspace(root));
                Directory.CreateDirectory(Path.Combine(root, "Art/sprites"));
                File.WriteAllText(Path.Combine(root, "Art/sprites/pxa.project.json"), "{}");
                StringAssert.EndsWith("Art/sprites", PxaStudioWindow.FindWorkspace(root));
            }
            finally { Directory.Delete(root, true); }
        }

        [Test]
        public void Script_IsFoundBesideThePackage() => Assert.That(File.Exists(PxaCliRun.Script()), "the CLI comes with the package or the repository");
    }
}
