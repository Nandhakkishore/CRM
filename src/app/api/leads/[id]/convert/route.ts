import { StageKey } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import {
  assertPermission,
  canEditRecord,
  companyScopeWhere,
  contactScopeWhere,
} from "@/lib/authz";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import { rupeesToPaise } from "@/lib/format";
import {
  computeFullName,
  extractBusinessDomain,
  normalizeCompanyName,
} from "@/lib/normalize";
import { requireApiUser } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { convertLeadSchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

/**
 * Atomically converts a Lead into Company + Contact + Deal (stage NEW) inside
 * a single database transaction with a row-level lock (`FOR UPDATE`).
 * Reuses existing Company/Contact ONLY if the caller has permission to access them.
 * Preserves history by linking existing Lead activities and tasks forward.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid lead ID.");

    const { user, meta } = await requireApiUser(request);
    await assertPermission(user, "leads", "convert", { ...meta, entityId: id });

    const body: unknown = await request.json();
    const parsed = convertLeadSchema.parse(body);
    const valuePaise = rupeesToPaise(parsed.dealValueRupees);
    const expectedCloseDate = parsed.expectedCloseDate
      ? new Date(`${parsed.expectedCloseDate}T00:00:00.000Z`)
      : null;

    const result = await prisma.$transaction(async (tx) => {
      // Row-level lock prevents race-condition double conversion
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "leads"
        WHERE "id" = ${id}::uuid AND "deleted_at" IS NULL
        FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw new NotFoundError("Lead not found.");
      }

      const lead = await tx.lead.findFirst({
        where: { id, deletedAt: null },
      });
      if (!lead) throw new NotFoundError("Lead not found.");

      if (!canEditRecord(user, "leads", lead.ownerId)) {
        await writeAuditLog(
          {
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role,
            action: "authz.denied",
            outcome: "DENIED",
            entityType: "lead",
            entityId: id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { requiredPermission: "leads:convert" },
          },
          tx,
        );
        throw new ForbiddenError();
      }

      if (lead.status === "CONVERTED" || lead.convertedDealId) {
        throw new ConflictError("This lead has already been converted.");
      }

      const newStage = await tx.pipelineStage.findUnique({
        where: { key: StageKey.NEW },
        select: { id: true },
      });
      if (!newStage) {
        throw new ConflictError("Pipeline stage NEW is missing. Run database seed.");
      }

      // 1. Reuse or create Company strictly within caller's accessible scope
      const targetCompanyName =
        parsed.companyName ??
        lead.companyName ??
        `${lead.fullName} (Account)`;
      const companyNameNormalized = normalizeCompanyName(targetCompanyName);
      const inferredDomain = extractBusinessDomain(lead.email);

      let companyId: string | null = null;
      let reusedCompany = false;

      const companyScope = companyScopeWhere(user);
      const matchedCompany = await tx.company.findFirst({
        where: {
          ...companyScope,
          OR: [
            { nameNormalized: companyNameNormalized },
            ...(inferredDomain ? [{ domain: inferredDomain }] : []),
          ],
        },
        select: { id: true },
      });

      if (matchedCompany) {
        companyId = matchedCompany.id;
        reusedCompany = true;
      } else {
        const createdCompany = await tx.company.create({
          data: {
            name: targetCompanyName,
            nameNormalized: companyNameNormalized,
            domain: inferredDomain,
            phone: lead.phone,
            phoneNormalized: lead.phoneNormalized,
            ownerId: lead.ownerId,
            createdById: user.id,
          },
          select: { id: true },
        });
        companyId = createdCompany.id;
      }

      // 2. Reuse or create Contact strictly within caller's accessible scope
      let contactId: string | null = null;
      let reusedContact = false;

      const contactScope = contactScopeWhere(user);
      const contactOr: Array<Record<string, string>> = [];
      if (lead.emailNormalized) contactOr.push({ emailNormalized: lead.emailNormalized });
      if (lead.phoneNormalized) contactOr.push({ phoneNormalized: lead.phoneNormalized });

      const matchedContact =
        contactOr.length > 0
          ? await tx.contact.findFirst({
              where: {
                ...contactScope,
                OR: contactOr,
              },
              select: { id: true, companyId: true },
            })
          : null;

      if (matchedContact) {
        contactId = matchedContact.id;
        reusedContact = true;
        if (!matchedContact.companyId && companyId) {
          await tx.contact.update({
            where: { id: matchedContact.id },
            data: { companyId },
          });
        }
      } else {
        const createdContact = await tx.contact.create({
          data: {
            firstName: lead.firstName,
            lastName: lead.lastName,
            fullName: computeFullName(lead.firstName, lead.lastName),
            email: lead.email,
            emailNormalized: lead.emailNormalized,
            phone: lead.phone,
            phoneNormalized: lead.phoneNormalized,
            companyId,
            ownerId: lead.ownerId,
            createdById: user.id,
          },
          select: { id: true },
        });
        contactId = createdContact.id;
      }

      // 3. Create Deal in stage NEW linked to sourceLeadId (unique prevents double conversion)
      const deal = await tx.deal.create({
        data: {
          title: parsed.dealTitle,
          valuePaise,
          currency: "INR",
          stageId: newStage.id,
          expectedCloseDate,
          companyId,
          contactId,
          sourceLeadId: lead.id,
          ownerId: lead.ownerId,
          createdById: user.id,
        },
        select: { id: true, title: true },
      });

      // 4. Mark Lead as CONVERTED and link all converted records
      const now = new Date();
      await tx.lead.update({
        where: { id: lead.id },
        data: {
          status: "CONVERTED",
          convertedAt: now,
          convertedById: user.id,
          convertedCompanyId: companyId,
          convertedContactId: contactId,
          convertedDealId: deal.id,
        },
      });

      // 5. Carry existing Lead activities & tasks forward so history stays visible on Company/Contact/Deal
      await tx.activity.updateMany({
        where: { leadId: lead.id, deletedAt: null },
        data: {
          companyId,
          contactId,
          dealId: deal.id,
        },
      });

      await tx.task.updateMany({
        where: { leadId: lead.id, deletedAt: null },
        data: {
          companyId,
          contactId,
          dealId: deal.id,
        },
      });

      // 6. Audit log
      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "lead.converted",
          outcome: "SUCCESS",
          entityType: "lead",
          entityId: lead.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            companyId,
            contactId,
            dealId: deal.id,
            reusedCompany,
            reusedContact,
          },
        },
        tx,
      );

      return {
        leadId: lead.id,
        companyId,
        contactId,
        dealId: deal.id,
        dealTitle: deal.title,
        reusedCompany,
        reusedContact,
      };
    });

    return privateJsonResponse(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
