import type { Database } from "bun:sqlite";
import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "../errors";
import { nowIso } from "../db";

export interface Pemilik {
  id: number;
  nama: string;
  username: string;
  password_hash: string;
  created_at: string;
  session_version: number;
}

export function ambilPemilik(db: Database): Pemilik | null {
  return (db.query("SELECT * FROM pemilik WHERE id = 1").get() as Pemilik | null) ?? null;
}

export async function buatPemilik(
  db: Database,
  input: { nama: string; username: string; password: string }
): Promise<void> {
  if (ambilPemilik(db)) {
    throw new AppError("Akun Pemilik sudah dibuat", 400);
  }
  const hash = await Bun.password.hash(input.password, { algorithm: "argon2id" });
  db.query(
    "INSERT INTO pemilik (id, nama, username, password_hash, created_at) VALUES (1, ?, ?, ?, ?)"
  ).run(input.nama.trim(), input.username.trim(), hash, nowIso());
}

export async function verifikasiLogin(
  db: Database,
  username: string,
  password: string
): Promise<Pemilik | null> {
  const pemilik = ambilPemilik(db);
  if (!pemilik) return null;
  if (pemilik.username !== username.trim()) return null;
  const cocok = await Bun.password.verify(password, pemilik.password_hash);
  return cocok ? pemilik : null;
}

export const NAMA_COOKIE_SESI = "sesi_toko";
const UMUR_SESI_MS = 1000 * 60 * 60 * 24 * 14;

function tandaTangan(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("hex");
}

export function buatTokenSesi(secret: string, versiSesi: number): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: 1, ver: versiSesi, exp: Date.now() + UMUR_SESI_MS })
  ).toString("base64url");
  return `${payload}.${tandaTangan(payload, secret)}`;
}

export function tokenSesiValid(
  token: string | undefined,
  secret: string,
  versiSesi: number
): boolean {
  if (!token) return false;
  const bagian = token.split(".");
  if (bagian.length !== 2) return false;
  const [payload, sig] = bagian;
  if (!payload || !sig) return false;
  const harapan = tandaTangan(payload, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(harapan);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: number;
      ver?: number;
      exp?: number;
    };
    return (
      data.uid === 1 &&
      data.ver === versiSesi &&
      typeof data.exp === "number" &&
      data.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export function cabutSemuaSesi(db: Database): void {
  db.query("UPDATE pemilik SET session_version = session_version + 1 WHERE id = 1").run();
}
