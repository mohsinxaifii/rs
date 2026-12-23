import bcrypt from "bcryptjs";

export const hashPasswordForSeed = (password: string) => bcrypt.hash(password, 12);
