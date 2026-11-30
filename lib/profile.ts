import { z } from "zod";

/** Matches the deployed name-only self-profile update contract. */
export const profileNameUpdateSchema = z.object({
  name: z.string().trim().min(1, "أدخل الاسم الظاهر.").max(200, "الاسم لا يتجاوز 200 حرف."),
}).strict().transform(({ name }) => ({ name: name.replace(/\s+/g, " ") }));

export type ProfileNameUpdate = z.output<typeof profileNameUpdateSchema>;
