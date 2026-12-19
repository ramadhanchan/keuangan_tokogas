import { z } from "zod";
import { AppError } from "../errors";
import { validBulan, validTanggal } from "./format";

export function uangSchema(label: string, min: number, max?: number) {
  let skema = z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .regex(/^-?\d+$/, `${label} harus berupa angka bulat`)
    .transform((s) => Number(s))
    .refine((n) => Number.isSafeInteger(n), `${label} tidak valid`)
    .refine((n) => n >= min, `${label} minimal ${min}`);
  if (max !== undefined) {
    skema = skema.refine((n) => n <= max, `${label} maksimal ${max}`);
  }
  return skema;
}

export function bulatSchema(label: string, min?: number, max?: number) {
  let skema = z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .regex(/^-?\d+$/, `${label} harus berupa angka bulat`)
    .transform((s) => Number(s))
    .refine((n) => Number.isSafeInteger(n), `${label} tidak valid`);
  if (min !== undefined) skema = skema.refine((n) => n >= min, `${label} minimal ${min}`);
  if (max !== undefined) skema = skema.refine((n) => n <= max, `${label} maksimal ${max}`);
  return skema;
}

export function teksWajib(label: string, max = 200) {
  return z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .max(max, `${label} maksimal ${max} karakter`);
}

export function teksOpsional(label: string, max = 500) {
  return z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .optional()
    .transform((s) => (s && s.length > 0 ? s : null));
}

export function tanggalSchema(label = "Tanggal") {
  return z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .refine((s) => validTanggal(s), `${label} tidak valid`);
}

export function bulanSchema(label = "Bulan") {
  return z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(1, `${label} wajib diisi`)
    .refine((s) => validBulan(s), `${label} tidak valid`);
}

export function parseDengan<T>(schema: z.ZodType<T>, data: unknown): T {
  const hasil = schema.safeParse(data);
  if (!hasil.success) {
    throw new AppError(hasil.error.issues[0]?.message ?? "Data tidak valid", 400);
  }
  return hasil.data;
}

export function ambilTeks(raw: unknown): string {
  if (typeof raw === "string") return raw;
  return "";
}

export function ambilBanyak(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is string => typeof x === "string");
  }
  if (typeof raw === "string") return [raw];
  return [];
}

export async function bacaForm(c: { req: { parseBody: () => Promise<Record<string, unknown>> } }): Promise<
  Record<string, unknown>
> {
  return (await c.req.parseBody()) as Record<string, unknown>;
}

export async function bacaFormData(c: {
  req: { text: () => Promise<string> };
}): Promise<URLSearchParams> {
  return new URLSearchParams(await c.req.text());
}

export function formObjek(params: URLSearchParams): Record<string, string> {
  const hasil: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    if (!(k in hasil)) hasil[k] = v;
  }
  return hasil;
}

export function formBanyak(params: URLSearchParams, key: string): string[] {
  return params.getAll(key);
}
