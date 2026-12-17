import "server-only";
import { spawn } from "node:child_process";
import { getSettings, saveChat } from "./settings";

// Текстът минава през променливи на средата, а не през командата, за да не може да се изпълни като код.
const SCRIPT = `
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$t = [Security.SecurityElement]::Escape($env:AURUM_TITLE); $b = [Security.SecurityElement]::Escape($env:AURUM_BODY); $u = [Security.SecurityElement]::Escape($env:AURUM_URL)
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml("<toast activationType='protocol' launch='$u'><visual><binding template='ToastGeneric'><text>$t</text><text>$b</text></binding></visual></toast>")
$id = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
$n = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id)
# преди първото известие Windows връща празно, това не е отказ
if ("$($n.Setting)" -like 'Disabled*') { exit 3 }
$n.Show((New-Object Windows.UI.Notifications.ToastNotification $x))
`;

export function toast(title: string, body: string, path = "/portfolio"): Promise<boolean> {
  if (process.platform !== "win32") return Promise.resolve(false);
  return new Promise((done) => {
    const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(SCRIPT, "utf16le").toString("base64")], {
      windowsHide: true, stdio: "ignore", timeout: 20_000,
      env: { ...process.env, AURUM_TITLE: title, AURUM_BODY: body, AURUM_URL: `http://localhost:3000${path}` },
    });
    p.on("error", () => done(false));
    p.on("exit", (c) => done(c === 0));
  });
}

async function tg(token: string, method: string, body?: object) {
  // Адресът съдържа ключа, затова грешките не го показват
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(10_000), cache: "no-store",
  }).catch(() => null);
  return r ? r.json().catch(() => null) : null;
}

/** Намира чата, от който собственикът е писал кода на бота. */
export async function linkTelegram(code: string): Promise<string | null> {
  const s = await getSettings();
  if (!s.telegram.token) return "Първо запази ключа от BotFather.";
  const d = await tg(s.telegram.token, "getUpdates", { allowed_updates: ["message"] });
  if (!d) return "Няма връзка с Telegram.";
  if (!d.ok) return "Telegram не приема този ключ. Провери го.";
  const hit = [...(d.result || [])].reverse().find((u: { message?: { text?: string; chat?: { type: string } } }) => u.message?.chat?.type === "private" && u.message.text?.trim() === code);
  if (!hit) return `Още не виждам съобщението. Прати на бота точно ${code} и опитай пак.`;
  await saveChat(String(hit.message.chat.id));
  return null;
}

export async function send(title: string, body: string, path?: string) {
  const s = await getSettings();
  const [windows, telegram] = await Promise.all([
    s.windows ? toast(title, body, path) : false,
    s.telegram.on && s.telegram.chatId ? tg(s.telegram.token, "sendMessage", { chat_id: s.telegram.chatId, text: `${title}\n${body}` }).then((d) => !!d?.ok) : false,
  ]);
  return { windows, telegram };
}
