type ObjectUrlApi = Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;

export function createLocalImagePreview(file?: File, objectUrlApi: ObjectUrlApi = URL) {
  return file ? objectUrlApi.createObjectURL(file) : undefined;
}

export function releaseLocalImagePreview(url?: string, objectUrlApi: ObjectUrlApi = URL) {
  if (url) objectUrlApi.revokeObjectURL(url);
}
