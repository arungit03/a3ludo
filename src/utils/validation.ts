import { z } from 'zod';

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters.')
  .max(20, 'Username must be at most 20 characters.')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username can only use letters, numbers, and underscores.');

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(32, 'Display name must be at most 32 characters.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
    .regex(/[0-9]/, 'Password must include at least one number.'),
});

export const resetPasswordRequestSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

export const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
      .regex(/[0-9]/, 'Password must include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const profileUpdateSchema = z.object({
  username: usernameSchema,
  displayName: z.string().trim().min(2).max(32),
  bio: z.string().trim().max(160, 'Bio must be 160 characters or less.'),
  avatarPreset: z.string().min(1).max(32),
});

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6,8}$/, 'Room codes must be 6-8 uppercase alphanumeric characters.');

export const chatMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty.')
    .max(240, 'Message must be 240 characters or less.'),
});

export const reportUserSchema = z.object({
  reportedUserId: z.string().trim().min(6, 'Invalid player identifier.').max(128),
  reason: z.enum(['harassment', 'cheating', 'spam', 'inappropriate_name', 'other']),
  details: z.string().trim().min(10, 'Please describe the issue (min 10 characters).').max(500),
});
