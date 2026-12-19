export interface KondisiQuery {
  syarat: string[];
  params: (string | number)[];
}

export function buatKondisiQuery(): KondisiQuery {
  return { syarat: [], params: [] };
}

export function tambahFilterRentangTanggal(
  kondisi: KondisiQuery,
  kolom: string,
  opsi: { dari?: string; sampai?: string }
): void {
  if (opsi.dari) {
    kondisi.syarat.push(`${kolom} >= ?`);
    kondisi.params.push(opsi.dari);
  }
  if (opsi.sampai) {
    kondisi.syarat.push(`${kolom} <= ?`);
    kondisi.params.push(opsi.sampai);
  }
}

export function klausaWhere(kondisi: KondisiQuery): string {
  return kondisi.syarat.length ? `WHERE ${kondisi.syarat.join(" AND ")}` : "";
}
