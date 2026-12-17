import fs from "node:fs/promises";
import path from "node:path";

const DIR = path.join(process.cwd(), "data");

export async function readStore<T>(name: string): Promise<T | null> {
  let raw: string;
  try {
    raw = await fs.readFile(path.join(DIR, name), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e; // заключен файл не е „празен“ файл, иначе бихме го презаписали
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    // повреден файл: пазим копие, вместо да го презапишем
    await fs.rename(path.join(DIR, name), path.join(DIR, `${name}.broken-${Date.now()}`));
    return null;
  }
}

export async function writeStore(name: string, value: unknown) {
  await fs.mkdir(DIR, { recursive: true });
  const tmp = path.join(DIR, `${name}.${process.pid}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(value));
  await fs.rename(tmp, path.join(DIR, name));
}
