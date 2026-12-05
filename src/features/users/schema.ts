import { z } from "zod";

export const userSchema = z.object({
  name: z.string().min(2, "Nama minimal 2 karakter").max(150, "Nama maksimal 150 karakter"),
  email: z.string().email("Alamat email tidak valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter").optional().or(z.literal("")),
  role: z.string().min(1, "Peran wajib dipilih").default("EDITOR"),
  isActive: z.boolean().default(true),
});

export type UserInput = z.infer<typeof userSchema>;
