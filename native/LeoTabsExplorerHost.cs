// SPDX-License-Identifier: MPL-2.0
// Native messaging host that lets the LeoTabs extension pick local paths and
// open them in Windows File Explorer. Chrome cannot launch Explorer directly.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class LeoTabsExplorerHost
{
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length >= 2 && args[0] == "--protocol")
            return HandleProtocol(args[1], args.Length >= 3 ? args[2] : "");
        if (args.Length >= 2 && args[0] == "--add-path")
            return HandleAddPath(args[1], args.Length >= 3 ? args[2] : "");
        try
        {
            Stream input = Console.OpenStandardInput();
            Stream output = Console.OpenStandardOutput();
            while (true)
            {
                Dictionary<string, object> message = ReadMessage(input);
                if (message == null) break;
                WriteMessage(output, Handle(message));
            }
            return 0;
        }
        catch (Exception error)
        {
            try
            {
                WriteMessage(Console.OpenStandardOutput(), Failure("host-error", error.Message));
            }
            catch
            {
                // Nothing else can be reported to the browser.
            }
            return 1;
        }
    }

    private static int HandleAddPath(string raw, string extensionId)
    {
        try
        {
            string path = (raw ?? "").Trim().Trim('"');
            if (path.Length == 0) return 1;
            string target = "chrome-extension://" + extensionId + "/app.html#local=" +
                Uri.EscapeDataString(path);
            LaunchBrowser(target);
            return 0;
        }
        catch
        {
            return 1;
        }
    }

    private static int HandleProtocol(string raw, string extensionId)
    {
        try
        {
            Uri uri = new Uri(raw);
            string host = uri.Host.ToLowerInvariant();
            string target;
            if (host == "save")
            {
                string url = QueryValue(uri.Query, "url");
                string title = QueryValue(uri.Query, "title");
                if (url.Length == 0) return 1;
                target = "chrome-extension://" + extensionId + "/app.html#save=" +
                    Uri.EscapeDataString(url) + "&title=" + Uri.EscapeDataString(title);
            }
            else if (host == "share")
            {
                string text = QueryValue(uri.Query, "text");
                target = "chrome-extension://" + extensionId + "/app.html#share=" +
                    Uri.EscapeDataString(text);
            }
            else
            {
                target = "chrome-extension://" + extensionId + "/app.html#library";
            }
            LaunchBrowser(target);
            return 0;
        }
        catch
        {
            return 1;
        }
    }

    private static string QueryValue(string query, string key)
    {
        string clean = (query ?? "").TrimStart('?');
        foreach (string part in clean.Split('&'))
        {
            int index = part.IndexOf('=');
            if (index <= 0) continue;
            if (Uri.UnescapeDataString(part.Substring(0, index)) == key)
                return Uri.UnescapeDataString(part.Substring(index + 1).Replace("+", " "));
        }
        return "";
    }

    private static void LaunchBrowser(string url)
    {
        List<string> candidates = new List<string>();
        AddRegistryCandidate(candidates, @"HKEY_CURRENT_USER\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe");
        AddRegistryCandidate(candidates, @"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe");
        AddRegistryCandidate(candidates, @"HKEY_CURRENT_USER\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe");
        AddRegistryCandidate(candidates, @"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe");
        AddRegistryCandidate(candidates, @"HKEY_CURRENT_USER\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\brave.exe");
        AddRegistryCandidate(candidates, @"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\brave.exe");
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%ProgramFiles%\Google\Chrome\Application\chrome.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%LocalAppData%\Google\Chrome\Application\chrome.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%LocalAppData%\Microsoft\Edge\Application\msedge.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%ProgramFiles(x86)%\BraveSoftware\Brave-Browser\Application\brave.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%LocalAppData%\BraveSoftware\Brave-Browser\Application\brave.exe"));
        candidates.Add(Environment.ExpandEnvironmentVariables(@"%LocalAppData%\Chromium\Application\chrome.exe"));

        foreach (string candidate in candidates)
        {
            if (String.IsNullOrWhiteSpace(candidate)) continue;
            string path = candidate.Trim().Trim('"');
            if (!File.Exists(path)) continue;
            try
            {
                ProcessStartInfo info = new ProcessStartInfo(path, Quote(url));
                info.UseShellExecute = false;
                Process.Start(info);
                return;
            }
            catch
            {
                // Try the next installed Chromium browser.
            }
        }
        MessageBox.Show(
            "لم يتم العثور على Chrome أو Edge. افتح LeoTabs من المتصفح ثم أعد المحاولة.",
            "LeoTabs",
            MessageBoxButtons.OK,
            MessageBoxIcon.Error);
    }

    private static void AddRegistryCandidate(List<string> candidates, string key)
    {
        try
        {
            string value = Registry.GetValue(key, "", null) as string;
            if (!String.IsNullOrEmpty(value)) candidates.Add(value);
        }
        catch
        {
            // The registry entry is missing or unreadable.
        }
    }

    private static Dictionary<string, object> Handle(Dictionary<string, object> message)
    {        string command = Value(message, "cmd").ToLowerInvariant();
        if (command == "ping") return Ping();
        if (command == "open") return Open(Value(message, "path"));
        if (command == "pick") return Pick(message);
        return Failure("unknown-command", "Unknown command.");
    }

    private static Dictionary<string, object> Ping()
    {
        Dictionary<string, object> response = Success();
        response["platform"] = "win32";
        response["version"] = "1.0";
        return response;
    }

    private static Dictionary<string, object> Pick(Dictionary<string, object> message)
    {
        string type = Value(message, "type").ToLowerInvariant();
        bool multiple = Value(message, "multiple").ToLowerInvariant() == "true";

        using (Form owner = new Form())
        {
            owner.Text = "LeoTabs";
            owner.ShowInTaskbar = false;
            owner.TopMost = true;
            owner.StartPosition = FormStartPosition.CenterScreen;
            owner.Size = new System.Drawing.Size(1, 1);
            owner.Opacity = 0;
            owner.Show();

            if (type == "file")
            {
                using (OpenFileDialog dialog = new OpenFileDialog())
                {
                    dialog.Title = "Choose a file for LeoTabs";
                    dialog.CheckFileExists = true;
                    dialog.Multiselect = multiple;
                    if (dialog.ShowDialog(owner) != DialogResult.OK) return Cancelled();
                    Dictionary<string, object> response = Success();
                    response["path"] = dialog.FileName;
                    if (multiple)
                    {
                        response["paths"] = dialog.FileNames;
                        response["path"] = dialog.FileNames.Length > 0 ? dialog.FileNames[0] : "";
                    }
                    return response;
                }
            }

            using (FolderBrowserDialog dialog = new FolderBrowserDialog())
            {
                dialog.Description = "Choose a folder for LeoTabs";
                dialog.ShowNewFolderButton = true;
                if (dialog.ShowDialog(owner) != DialogResult.OK) return Cancelled();
                Dictionary<string, object> response = Success();
                response["path"] = dialog.SelectedPath;
                return response;
            }
        }
    }

    private static Dictionary<string, object> Open(string rawPath)
    {
        string path = (rawPath ?? "").Trim().Trim('"');
        path = Environment.ExpandEnvironmentVariables(path);
        if (path.Length == 0) return Failure("invalid-path", "Empty path.");
        if (!Path.IsPathRooted(path)) return Failure("invalid-path", "Only absolute paths are supported.");

        if (Directory.Exists(path))
            return Launch(Quote(path));
        if (File.Exists(path))
            return Launch("/select," + Quote(path));
        return Failure("not-found", "Path not found.");
    }

    private static Dictionary<string, object> Launch(string arguments)
    {
        ProcessStartInfo info = new ProcessStartInfo("explorer.exe", arguments);
        info.UseShellExecute = true;
        info.WindowStyle = ProcessWindowStyle.Normal;
        Process.Start(info);
        return Success();
    }

    private static string Quote(string path)
    {
        return "\"" + path.Replace("\"", "") + "\"";
    }

    private static string Value(Dictionary<string, object> message, string key)
    {
        object value;
        if (message != null && message.TryGetValue(key, out value) && value != null)
            return Convert.ToString(value);
        return "";
    }

    private static Dictionary<string, object> ReadMessage(Stream input)
    {
        byte[] lengthBytes = new byte[4];
        if (!ReadExactly(input, lengthBytes, 4)) return null;
        int length = lengthBytes[0] | (lengthBytes[1] << 8) | (lengthBytes[2] << 16) | (lengthBytes[3] << 24);
        if (length <= 0 || length > 16 * 1024 * 1024) return null;
        byte[] body = new byte[length];
        if (!ReadExactly(input, body, length)) return null;
        object parsed = Json.DeserializeObject(Encoding.UTF8.GetString(body));
        return parsed as Dictionary<string, object> ?? new Dictionary<string, object>();
    }

    private static bool ReadExactly(Stream input, byte[] buffer, int count)
    {
        int offset = 0;
        while (offset < count)
        {
            int read = input.Read(buffer, offset, count - offset);
            if (read <= 0) return false;
            offset += read;
        }
        return true;
    }

    private static void WriteMessage(Stream output, Dictionary<string, object> message)
    {
        byte[] body = Encoding.UTF8.GetBytes(Json.Serialize(message));
        byte[] length = new byte[]
        {
            (byte)(body.Length & 0xFF),
            (byte)((body.Length >> 8) & 0xFF),
            (byte)((body.Length >> 16) & 0xFF),
            (byte)((body.Length >> 24) & 0xFF)
        };
        output.Write(length, 0, 4);
        output.Write(body, 0, body.Length);
        output.Flush();
    }

    private static Dictionary<string, object> Success()
    {
        Dictionary<string, object> response = new Dictionary<string, object>();
        response["ok"] = true;
        return response;
    }

    private static Dictionary<string, object> Cancelled()
    {
        Dictionary<string, object> response = Success();
        response["cancelled"] = true;
        return response;
    }

    private static Dictionary<string, object> Failure(string code, string message)
    {
        Dictionary<string, object> response = Success();
        response["ok"] = false;
        response["error"] = code;
        response["message"] = message;
        return response;
    }
}
