// Compile alongside native/*.cs with /target:exe /main:BindingTests.
// Run from the repository root. This never starts the tray or watches Explorer.
using System;
using System.IO;
using System.Text;

internal static class BindingTests
{
    const string Marker = "zenitsu-lively-wallpaper-v1";
    static int checks;

    static void Check(string label, string expected, string actual)
    {
        if (expected != actual) throw new Exception(label + " expected " + expected + ", got " + actual);
        checks++;
    }

    static string Fixture(string parent, string name)
    {
        var project = Path.Combine(parent, "Library", "wallpapers", name);
        Directory.CreateDirectory(project);
        foreach (string file in new[] { "index.html", "LivelyInfo.json", "light.js", "paths.js",
                                         "storm.js", "ink.js", "state.json", "state.js" })
            File.WriteAllText(Path.Combine(project, file), "fixture");
        File.WriteAllText(Path.Combine(project, "zenitsu.id"), Marker + "\n");
        return project;
    }

    static string Entry(string path, bool primary)
    {
        return "{\"LivelyInfoPath\":\"" + path.Replace("\\", "\\\\") +
               "\",\"LivelyScreen\":{\"IsPrimary\":" + (primary ? "true" : "false") + "}}";
    }

    static void Select(string data, string primary, string secondary = null)
    {
        string entries = (secondary == null ? "" : Entry(secondary, false) + ",") + Entry(primary, true);
        File.WriteAllText(Path.Combine(data, "WallpaperLayout.json"), "[" + entries + "]", new UTF8Encoding(false));
    }

    static void Main()
    {
        string root = Path.GetFullPath(Path.Combine("build", "helper-test", Guid.NewGuid().ToString("N")));
        string local = Path.Combine(root, "Lively Wallpaper");
        string store = Path.Combine(root, @"Packages\12030rocksdanister.LivelyWallpaper_97hta09mmv6hy\LocalCache\Local\Lively Wallpaper");
        string one = Fixture(local, "first"), two = Fixture(local, "重新导入 2");
        string unrelated = Fixture(local, "other");
        string third = Fixture(store, "third");
        File.WriteAllText(Path.Combine(unrelated, "zenitsu.id"), "another-id");
        using (var binding = new WallpaperBinding(root))
        {
            Check("not launched", null, binding.Selected(true, true, false));
            Select(local, one);
            Check("Lively absent", null, binding.Selected(false, true, false));
            Check("player absent", null, binding.Selected(true, false, false));
            Check("active", one, binding.Selected(true, true, false));
            Select(local, unrelated, one);
            Check("switch away / secondary ignored", null, binding.Selected(true, true, false));
            Select(local, one, unrelated);
            Check("switch back", one, binding.Selected(true, true, false));
            Select(local, two + "\\");
            Check("another import", two, binding.Selected(true, true, false));
            Select(local, "..\\fake");
            Check("relative", null, binding.Selected(true, true, false));
            Select(local, @"\\invalid\outside");
            Check("UNC", null, binding.Selected(true, true, false));
            Select(local, @"\\?\C:\outside");
            Check("device path", null, binding.Selected(true, true, false));
            Select(local, one + @"\..\first");
            Check("traversal", null, binding.Selected(true, true, false));
            Select(local, local);
            Check("no marker", null, binding.Selected(true, true, false));
            File.WriteAllText(Path.Combine(local, "WallpaperLayout.json"), "[{");
            Check("partial layout", null, binding.Selected(true, true, false));
            Select(store, third);
            Check("Store physical", third, binding.Selected(true, true, true));
            Select(store, Path.Combine(local, "Library", "wallpapers", "third"));
            Check("Store virtualization", third, binding.Selected(true, true, true));
            Select(local, one);
            File.Move(Path.Combine(one, "state.js"), Path.Combine(one, "missing.js"));
            Check("state absent", null, binding.Selected(true, true, false));
        }
        Console.WriteLine("Wallpaper binding checks passed: " + checks);
    }
}
