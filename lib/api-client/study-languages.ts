import type { AxiosRequestConfig } from "axios";
import { z } from "zod";

import { apiClient } from "@/lib/api-client/client";
import { teachingLanguageCodeSchema, uuidSchema } from "@/lib/university-schemas";

const studyLanguageSchema = z.object({
  id: uuidSchema,
  code: teachingLanguageCodeSchema,
  nameAr: z.string(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

const responseSchema = z.object({
  success: z.literal(true),
  data: z.object({ items: z.array(studyLanguageSchema) }),
});

export type StudyLanguage = z.infer<typeof studyLanguageSchema>;
const languageCodeSchema = teachingLanguageCodeSchema;
const createInputSchema = z.object({
  code: languageCodeSchema,
  nameAr: z.string().trim().min(1).max(200),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
}).strict();
const updateInputSchema = z.object({
  nameAr: z.string().trim().min(1).max(200).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "لا توجد تغييرات للحفظ.");

export type StudyLanguageCreateInput = z.infer<typeof createInputSchema>;
export type StudyLanguageUpdateInput = z.infer<typeof updateInputSchema>;
const itemResponseSchema = z.object({ success: z.literal(true), data: studyLanguageSchema });

/** Admin catalog includes inactive values so historical program records remain legible. */
export const studyLanguageCatalogApi = {
  async list(config?: Pick<AxiosRequestConfig, "signal">): Promise<StudyLanguage[]> {
    const response = await apiClient.get("/admin/study-languages", config);
    return responseSchema.parse(response.data).data.items;
  },
  async create(input: StudyLanguageCreateInput): Promise<StudyLanguage> {
    const response = await apiClient.post("/admin/study-languages", createInputSchema.parse(input));
    return itemResponseSchema.parse(response.data).data;
  },
  async update(id: string, input: StudyLanguageUpdateInput): Promise<StudyLanguage> {
    const response = await apiClient.patch(`/admin/study-languages/${uuidSchema.parse(id)}`, updateInputSchema.parse(input));
    return itemResponseSchema.parse(response.data).data;
  },
};
