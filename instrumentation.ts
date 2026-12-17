/** При пускане на приложението: обновява модела и дневника, после проверява на всеки 30 минути. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("./lib/brain")).startLoop();
}
