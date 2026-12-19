import { supabase } from '../lib/supabase';

type RegisterInput = {
  username: string;
  email: string;
  password: string;
};

type LoginInput = {
  email: string;
  password: string;
};

export async function registerUser({ username, email, password }: RegisterInput) {
  return supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: username.trim(),
      },
    },
  });
}

export async function loginUser({ email, password }: LoginInput) {
  return supabase.auth.signInWithPassword({
    email,
    password,
  });
}

export async function requestPasswordReset(email: string) {
  return supabase.auth.resetPasswordForEmail(email);
}
