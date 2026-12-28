import { z } from "zod";

export const UserRoleSchema = z.enum(["consumer", "developer", "admin"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

/** Self-registration may only request consumer or developer roles; admin is strictly forbidden. */
export const SelfRegisterRoleSchema = z.enum(["consumer", "developer"]);
export type SelfRegisterRole = z.infer<typeof SelfRegisterRoleSchema>;

export const VisibilitySchema = z.enum(["public", "discoverable", "private"]);
export type Visibility = z.infer<typeof VisibilitySchema>;

export const PricingModeSchema = z.enum(["free_local", "per_execution", "subscription"]);
export type PricingMode = z.infer<typeof PricingModeSchema>;

export const RegisterRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("A valid email address is required.").max(254),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters.")
      .max(128, "Password must be at most 128 characters.")
      .regex(/[A-Za-z]/, "Password must contain at least one letter.")
      .regex(/[0-9]/, "Password must contain at least one number."),
    displayName: z
      .string()
      .trim()
      .min(2, "Display name must be at least 2 characters.")
      .max(80, "Display name must be at most 80 characters."),
    role: SelfRegisterRoleSchema.default("consumer"),
  })
  .strict();
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("A valid email address is required.").max(254),
    password: z.string().min(1, "Password is required.").max(128),
  })
  .strict();
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const UpdateUserRoleRequestSchema = z
  .object({
    role: UserRoleSchema,
  })
  .strict();
export type UpdateUserRoleRequest = z.infer<typeof UpdateUserRoleRequestSchema>;

export const PaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  emailVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const VerifyEmailRequestSchema = z
  .object({
    token: z.string().trim().min(16, "Verification token is required.").max(256),
  })
  .strict();

export const ForgotPasswordRequestSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("A valid email address is required.").max(254),
  })
  .strict();

export const ResetPasswordRequestSchema = z
  .object({
    token: z.string().trim().min(16, "Reset token is required.").max(256),
    newPassword: z
      .string()
      .min(10, "Password must be at least 10 characters.")
      .max(128, "Password must be at most 128 characters.")
      .regex(/[A-Za-z]/, "Password must contain at least one letter.")
      .regex(/[0-9]/, "Password must contain at least one number."),
  })
  .strict();

export interface WalletSummary {
  balanceMicrocredits: number;
  reservedMicrocredits: number;
  availableMicrocredits: number;
  currency: string;
  updatedAt: string;
}

export interface SessionInfo {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  status: "success" | "failure" | "denied";
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export const ROLE_PERMISSIONS = {
  consumer: ["marketplace:read", "playground:local", "playground:hosted", "billing:self", "session:self"],
  developer: [
    "marketplace:read",
    "playground:local",
    "playground:hosted",
    "billing:self",
    "session:self",
    "studio:write",
    "networks:publish",
    "analytics:self",
  ],
  admin: [
    "marketplace:read",
    "playground:local",
    "playground:hosted",
    "billing:self",
    "session:self",
    "studio:write",
    "networks:publish",
    "analytics:self",
    "admin:users",
    "admin:audit",
    "admin:moderation",
  ],
} as const;

export type Permission = (typeof ROLE_PERMISSIONS)["admin"][number];

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[role] as readonly string[]).includes(permission);
}

export function hasRole(role: UserRole, allowed: readonly UserRole[]): boolean {
  return allowed.includes(role);
}
