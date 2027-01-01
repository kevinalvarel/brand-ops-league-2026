import { z } from "zod";

export const MAX_PASSWORD_LENGTH = 72;

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(80, "Nama maksimal 80 karakter."),
  email: z.email("Masukkan alamat email yang valid.").trim().toLowerCase(),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(
      MAX_PASSWORD_LENGTH,
      `Password maksimal ${MAX_PASSWORD_LENGTH} karakter.`,
    ),
});

export const registerFormSchema = registerSchema
  .extend({
    confirmPassword: z
      .string()
      .min(1, "Konfirmasi password wajib diisi.")
      .max(MAX_PASSWORD_LENGTH),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi password tidak cocok.",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z.email("Masukkan alamat email yang valid.").trim().toLowerCase(),
  password: z
    .string()
    .min(1, "Password wajib diisi.")
    .max(
      MAX_PASSWORD_LENGTH,
      `Password maksimal ${MAX_PASSWORD_LENGTH} karakter.`,
    ),
});

export const switchBrandSchema = z.object({
  brandId: z.uuid("ID brand tidak valid."),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type RegisterFormInput = z.infer<typeof registerFormSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SwitchBrandInput = z.infer<typeof switchBrandSchema>;
