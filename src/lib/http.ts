import { BankError } from './ledger';
export function errorResponse(error: unknown) {
  if (error instanceof BankError) return Response.json({ error: error.message }, { status: error.status });
  console.error(error);
  return Response.json({ error: 'Internal server error' }, { status: 500 });
}
export async function jsonObject(request: Request): Promise<Record<string, unknown>> {
  let value: unknown;
  try { value = await request.json(); } catch { throw new BankError('Valid JSON is required'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BankError('JSON object is required');
  return value as Record<string, unknown>;
}
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function requireUuid(value: string) { if (!uuidPattern.test(value)) throw new BankError('Invalid identifier'); }
