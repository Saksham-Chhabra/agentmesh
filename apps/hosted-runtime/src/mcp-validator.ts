/**
 * Strict runtime validator for model-generated MCP tool calls.
 * Never trust model-generated arguments or let a model self-authorize writes.
 */
export interface JsonSchemaLike {
  type?: string;
  required?: string[];
  properties?: Record<string, { type?: string; enum?: unknown[]; minLength?: number; maxLength?: number }>;
  additionalProperties?: boolean;
}

export interface ToolValidationResult {
  valid: boolean;
  requiresConfirmation: boolean;
  errors: string[];
}

export function validateToolCallArgs(input: {
  toolName: string;
  schema: JsonSchemaLike;
  args: Record<string, unknown>;
  isWriteOperation: boolean;
  writeConfirmed: boolean;
  idempotencyKey?: string;
  allowedTools?: string[];
}): ToolValidationResult {
  const errors: string[] = [];

  if (input.allowedTools && !input.allowedTools.includes(input.toolName)) {
    errors.push(`Tool "${input.toolName}" is not in the approved allowlist.`);
  }

  // Check required keys
  for (const key of input.schema.required ?? []) {
    if (!Object.prototype.hasOwnProperty.call(input.args, key) || input.args[key] === undefined || input.args[key] === null) {
      errors.push(`Missing required argument "${key}".`);
    }
  }

  const props = input.schema.properties ?? {};
  if (input.schema.additionalProperties === false) {
    for (const key of Object.keys(input.args)) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) {
        errors.push(`Unexpected argument "${key}" (additionalProperties: false).`);
      }
    }
  }

  for (const [key, spec] of Object.entries(props)) {
    if (!Object.prototype.hasOwnProperty.call(input.args, key)) continue;
    const val = input.args[key];
    if (spec.type === "string") {
      if (typeof val !== "string") errors.push(`Argument "${key}" must be a string.`);
      else {
        if (spec.minLength !== undefined && val.length < spec.minLength) {
          errors.push(`Argument "${key}" must be at least ${spec.minLength} characters.`);
        }
        if (spec.maxLength !== undefined && val.length > spec.maxLength) {
          errors.push(`Argument "${key}" must be at most ${spec.maxLength} characters.`);
        }
      }
    } else if (spec.type === "number" || spec.type === "integer") {
      if (typeof val !== "number" || !Number.isFinite(val)) errors.push(`Argument "${key}" must be a finite number.`);
      if (spec.type === "integer" && typeof val === "number" && !Number.isInteger(val)) {
        errors.push(`Argument "${key}" must be an integer.`);
      }
    } else if (spec.type === "boolean") {
      if (typeof val !== "boolean") errors.push(`Argument "${key}" must be a boolean.`);
    } else if (spec.type === "array") {
      if (!Array.isArray(val)) errors.push(`Argument "${key}" must be an array.`);
    } else if (spec.type === "object") {
      if (!val || typeof val !== "object" || Array.isArray(val)) errors.push(`Argument "${key}" must be an object.`);
    }
    if (spec.enum && !spec.enum.includes(val)) {
      errors.push(`Argument "${key}" must be one of: ${spec.enum.join(", ")}.`);
    }
  }

  const requiresConfirmation = input.isWriteOperation && !input.writeConfirmed;
  if (requiresConfirmation) {
    errors.push(`Write tool "${input.toolName}" requires explicit user confirmation before execution.`);
  }
  if (input.isWriteOperation && input.writeConfirmed && !input.idempotencyKey?.trim()) {
    errors.push(`Confirmed write tool "${input.toolName}" requires an idempotencyKey to prevent duplicate writes.`);
  }

  return {
    valid: errors.length === 0,
    requiresConfirmation,
    errors,
  };
}
