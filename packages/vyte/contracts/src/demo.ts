import { userSchema } from '@contracts/auth';
import { z } from 'zod';

/** A demo account: signed in without email and password, deleted with its data at `expiresAt`. */
export const demoSchema = z.object({ expiresAt: z.iso.datetime() });

/** The account `POST /demo` created and signed in. */
export const demoStartResponseSchema = z.object({ user: userSchema, demo: demoSchema });
/** `null` for a regular account. */
export const demoResponseSchema = z.object({ demo: demoSchema.nullable() });

// The wire format as a client sees it. Times are ISO 8601 strings.
export type DemoDto = z.output<typeof demoSchema>;
export type DemoStartResponseDto = z.output<typeof demoStartResponseSchema>;
export type DemoResponseDto = z.output<typeof demoResponseSchema>;
