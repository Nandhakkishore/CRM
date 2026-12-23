import { prisma } from "@/lib/db";
import {
  companyScopeWhere,
  contactScopeWhere,
  dealScopeWhere,
  leadScopeWhere,
} from "@/lib/authz";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import { normalizeEmail, normalizePhone } from "@/lib/normalize";
import { formatINRFromPaise } from "@/lib/format";
import { requireApiUser } from "@/lib/session-guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiUser(request);
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";

    if (q.length < 2) {
      return privateJsonResponse({
        leads: [],
        companies: [],
        contacts: [],
        deals: [],
      });
    }

    const emailQ = normalizeEmail(q);
    const phoneQ = normalizePhone(q);

    const [leads, companies, contacts, deals] = await Promise.all([
      prisma.lead.findMany({
        where: {
          ...leadScopeWhere(user),
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { companyName: { contains: q, mode: "insensitive" } },
            { emailNormalized: { contains: emailQ } },
            ...(phoneQ.length >= 3 ? [{ phoneNormalized: { contains: phoneQ } }] : []),
          ],
        },
        take: 5,
        orderBy: { updatedAt: "desc" },
        select: { id: true, fullName: true, companyName: true, status: true },
      }),
      prisma.company.findMany({
        where: {
          ...companyScopeWhere(user),
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { domain: { contains: emailQ, mode: "insensitive" } },
          ],
        },
        take: 5,
        orderBy: { updatedAt: "desc" },
        select: { id: true, name: true, city: true, industry: true },
      }),
      prisma.contact.findMany({
        where: {
          ...contactScopeWhere(user),
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { emailNormalized: { contains: emailQ } },
            ...(phoneQ.length >= 3 ? [{ phoneNormalized: { contains: phoneQ } }] : []),
          ],
        },
        take: 5,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          fullName: true,
          email: true,
          company: { select: { name: true } },
        },
      }),
      prisma.deal.findMany({
        where: {
          ...dealScopeWhere(user),
          title: { contains: q, mode: "insensitive" },
        },
        take: 5,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          title: true,
          valuePaise: true,
          stage: { select: { name: true } },
        },
      }),
    ]);

    return privateJsonResponse({
      leads,
      companies,
      contacts: contacts.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        email: c.email,
        companyName: c.company?.name ?? null,
      })),
      deals: deals.map((d) => ({
        id: d.id,
        title: d.title,
        valueFormatted: formatINRFromPaise(d.valuePaise),
        stageName: d.stage.name,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
