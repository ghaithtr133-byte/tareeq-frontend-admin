export class UniversityRelatedSaveError extends Error {
  constructor(
    readonly sectionId: "university-programs" | "university-admission-requirements" | "university-gallery",
    readonly fieldId?: string,
  ) {
    super("UNIVERSITY_RELATED_SAVE_FAILED");
  }
}

export class UniversityRelatedValidationError extends Error {
  constructor(
    readonly sectionId: "university-programs" | "university-admission-requirements" | "university-gallery",
    readonly fieldId?: string,
  ) {
    super("UNIVERSITY_RELATED_VALIDATION_FAILED");
  }
}

export type UniversityRelatedSaveCoordinator = {
  hasPendingChanges: boolean;
  /** Validates child drafts before parent uploads or mutations begin. */
  validate: (parentStatus: "DRAFT" | "PUBLISHED" | "ARCHIVED") => void;
  save: (universityId: string, parentStatus: "DRAFT" | "PUBLISHED" | "ARCHIVED") => Promise<void>;
};
