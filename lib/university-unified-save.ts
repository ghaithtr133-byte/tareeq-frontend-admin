export class UniversityRelatedSaveError extends Error {
  constructor(
    readonly sectionId: "university-programs" | "university-admission-requirements" | "university-gallery",
  ) {
    super("UNIVERSITY_RELATED_SAVE_FAILED");
  }
}

export type UniversityRelatedSaveCoordinator = {
  hasPendingChanges: boolean;
  save: (universityId: string) => Promise<void>;
};
