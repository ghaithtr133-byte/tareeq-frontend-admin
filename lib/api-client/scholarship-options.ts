import { apiClient } from "@/lib/api-client/client";

export type ScholarshipOptionKind = "studyLevel" | "fundingType";
export type ScholarshipOptionType = "STUDY_LEVEL" | "FUNDING_TYPE";

export interface ScholarshipOption {
  id: string;
  type: ScholarshipOptionType;
  code: string;
  nameAr: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const scholarshipOptionTypeForKind: Record<ScholarshipOptionKind, ScholarshipOptionType> = {
  studyLevel: "STUDY_LEVEL",
  fundingType: "FUNDING_TYPE",
};

export interface ScholarshipOptionCreateInput {
  type: ScholarshipOptionType;
  nameAr: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface ScholarshipOptionUpdateInput {
  nameAr?: string;
  isActive?: boolean;
  sortOrder?: number;
}

type SuccessEnvelope<T> = { success: true; data: T };

export const scholarshipOptionApi = {
  async list(type: ScholarshipOptionType, activeOnly?: boolean): Promise<{ items: ScholarshipOption[] }> {
    const response = await apiClient.get<SuccessEnvelope<{ items: ScholarshipOption[] }>>(
      "/admin/scholarship-options",
      { params: { type, ...(activeOnly === undefined ? {} : { activeOnly: String(activeOnly) }) } },
    );
    return response.data.data;
  },
  async create(input: ScholarshipOptionCreateInput): Promise<ScholarshipOption> {
    const response = await apiClient.post<SuccessEnvelope<ScholarshipOption>>(
      "/admin/scholarship-options",
      input,
    );
    return response.data.data;
  },
  async update(id: string, input: ScholarshipOptionUpdateInput): Promise<ScholarshipOption> {
    const response = await apiClient.patch<SuccessEnvelope<ScholarshipOption>>(
      `/admin/scholarship-options/${id}`,
      input,
    );
    return response.data.data;
  },
};
