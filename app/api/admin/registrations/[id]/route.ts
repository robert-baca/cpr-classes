import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAdminAuthenticated, unauthorized } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  if (!(await isAdminAuthenticated())) return unauthorized();
  try {
    const { id } = await params;
    const regId = parseInt(id);
    const sql = getDb();
    const body = await req.json();

    // Fetch current row to merge
    const rows = await sql`SELECT * FROM registrations WHERE id = ${regId}`;
    if (!rows[0]) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const current = rows[0];

    const attended = "attended" in body ? body.attended : current.attended;
    const passed = "passed" in body ? body.passed : current.passed;
    const card_number = "card_number" in body ? (body.card_number || null) : current.card_number;
    const card_issued_at = "card_issued_at" in body ? (body.card_issued_at || null) : current.card_issued_at;
    const card_expires_at = "card_expires_at" in body ? (body.card_expires_at || null) : current.card_expires_at;
    const notes = "notes" in body ? (body.notes || null) : current.notes;
    const first_name = "first_name" in body ? (body.first_name || current.first_name) : current.first_name;
    const last_name = "last_name" in body ? (body.last_name || current.last_name) : current.last_name;
    const email = "email" in body ? (body.email || current.email) : current.email;
    const phone = "phone" in body ? (body.phone || null) : current.phone;
    const address = "address" in body ? (body.address || null) : current.address;
    const organization = "organization" in body ? (body.organization || null) : current.organization;

    await sql`
      UPDATE registrations SET
        attended = ${attended},
        passed = ${passed},
        card_number = ${card_number},
        card_issued_at = ${card_issued_at},
        card_expires_at = ${card_expires_at},
        notes = ${notes},
        first_name = ${first_name},
        last_name = ${last_name},
        email = ${email},
        phone = ${phone},
        address = ${address},
        organization = ${organization}
      WHERE id = ${regId}
    `;

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  if (!(await isAdminAuthenticated())) return unauthorized();
  try {
    const { id } = await params;
    const sql = getDb();
    await sql`DELETE FROM registrations WHERE id = ${parseInt(id)}`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
