import { checkDuplicatesNonLeaking } from "@/lib/crm-service";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import { normalizeEmail, normalizePhone } from "@/lib/normalize";
import { requireApiPermission } from "@/lib/session-guard";
import { duplicateCheckSchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "leads", "read");
    const body: unknown = await request.json();
    const parsed = duplicateCheckSchema.parse(body);

    const emailNormalized = parsed.email ? normalizeEmail(parsed.email) : null;
    const phoneNormalized = parsed.phone ? normalizePhone(parsed.phone) || null : null;

    const result = await checkDuplicatesNonLeaking(user, {
      emailNormalized,
      phoneNormalized,
      excludeLeadId: parsed.excludeLeadId,
      excludeContactId: parsed.excludeContactId,
    });

    return privateJsonResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
