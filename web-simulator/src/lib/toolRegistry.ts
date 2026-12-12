import { TOOL_API_REGISTRY } from '../data/seedData';
import { RiskLevel, ToolApiDefinition } from '../types/assistant';

export interface ToolValidationResult {
  valid: boolean;
  definition?: ToolApiDefinition;
  riskLevel: RiskLevel;
  requiresConfirmation: boolean;
  requiresBiometric: boolean;
  reason?: string;
}

/**
 * Deterministic Tool Schema & Risk Validator (Spec 2.0 Section 10)
 * Models never execute OS commands directly; they emit structured tool JSON validated here.
 */
export function validateToolInvocation(
  toolName: string,
  parameters: Record<string, string | number | boolean>,
  enabledTools: Record<string, boolean>,
  requireBiometricForSensitive: boolean
): ToolValidationResult {
  const def = TOOL_API_REGISTRY.find((t) => t.name === toolName);
  if (!def) {
    return {
      valid: false,
      riskLevel: 'sensitive_external',
      requiresConfirmation: true,
      requiresBiometric: true,
      reason: `الأداة "${toolName}" غير موجودة في القائمة المسموحة (Allowlisted Tool Registry).`,
    };
  }

  if (enabledTools[toolName] === false) {
    return {
      valid: false,
      definition: def,
      riskLevel: def.riskLevel,
      requiresConfirmation: def.requiresConfirmation,
      requiresBiometric: def.requiresBiometric,
      reason: `الأداة "${def.arabicLabel}" معطلة حالياً من إعدادات الأدوات والتكاملات.`,
    };
  }

  // Validate required parameter types deterministically
  if (toolName === 'reminder.create') {
    if (typeof parameters.title !== 'string' || parameters.title.trim().length < 2) {
      return {
        valid: false,
        definition: def,
        riskLevel: def.riskLevel,
        requiresConfirmation: false,
        requiresBiometric: false,
        reason: 'عنوان التذكير غير مكتمل في مخطط الأداة.',
      };
    }
  }

  if (toolName === 'file.delete') {
    if (typeof parameters.folder !== 'string' || !parameters.folder.trim()) {
      return {
        valid: false,
        definition: def,
        riskLevel: def.riskLevel,
        requiresConfirmation: true,
        requiresBiometric: true,
        reason: 'يجب تحديد المجلد المستهدف للحذف بوضوح.',
      };
    }
  }

  return {
    valid: true,
    definition: def,
    riskLevel: def.riskLevel,
    requiresConfirmation: def.requiresConfirmation,
    requiresBiometric: requireBiometricForSensitive && def.requiresBiometric,
  };
}
