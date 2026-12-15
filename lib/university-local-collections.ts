import type { ManagementValues } from "@/lib/university-form";

export type LocalProgramRecord = {
  id: string;
  values: ManagementValues;
  persistedId?: string;
  removed?: boolean;
};

export type LocalGalleryRecord = {
  id: string;
  values: ManagementValues;
  file?: File;
  persistedId?: string;
  removed?: boolean;
};

export function upsertLocalRecord<T extends { id: string }>(records: T[], record: T) {
  const index = records.findIndex((item) => item.id === record.id);
  return index < 0 ? [...records, record] : records.map((item, position) => position === index ? record : item);
}

export function removeLocalRecord<T extends { id: string; persistedId?: string; removed?: boolean }>(records: T[], id: string) {
  return records.flatMap((record) => record.id !== id ? [record] : record.persistedId ? [{ ...record, removed: true }] : []);
}

export function moveLocalRecord<T>(records: T[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= records.length || to >= records.length) return records;
  const next = [...records];
  const [record] = next.splice(from, 1);
  next.splice(to, 0, record);
  return next;
}
