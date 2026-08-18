import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated, unauthorized } from "@/lib/auth";
import { getDb } from "@/lib/db";
import JSZip from "jszip";
import {
  fillExamSheet,
  fillCourseEvaluation,
  fillQuizResults,
  makeAdultSkillsChecklist,
  makeInfantSkillsChecklist,
} from "@/lib/pdf-forms";
import type { CPRClass, Registration, Evaluation, QuizResult } from "@/lib/types";

export const maxDuration = 60;

async function fetchTemplate(baseUrl: string, filename: string): Promise<Uint8Array> {
  const res = await fetch(`${baseUrl}/templates/${encodeURIComponent(filename)}`);
  if (!res.ok) throw new Error(`Template fetch failed: ${filename} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) return unauthorized();

  const { id } = await params;
  const regId = parseInt(id);
  const sql = getDb();

  try {
    const regRows = await sql`SELECT * FROM registrations WHERE id = ${regId}`;
    if (!regRows[0]) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }
    const reg = regRows[0] as Registration;

    const [classRows, evalRows, quizRows] = await Promise.all([
      sql`SELECT * FROM classes WHERE id = ${reg.class_id}`,
      sql`SELECT * FROM evaluations WHERE registration_id = ${regId}`,
      sql`SELECT * FROM quiz_results WHERE registration_id = ${regId}`.catch(() => []),
    ]);

    if (!classRows[0]) {
      return NextResponse.json({ error: "Class not found" }, { status: 404 });
    }

    const cls   = classRows[0] as CPRClass;
    const evalData = (evalRows[0] as Evaluation) ?? null;
    const quizData = (quizRows[0] as QuizResult) ?? null;
    const base = req.nextUrl.origin;

    const examBytes = await fetchTemplate(base, "EXAM SHEET.pdf");

    const [exam, eval_, adultChecklist, infantChecklist] = await Promise.all([
      fillExamSheet(reg, cls, examBytes),
      fillCourseEvaluation(reg, cls, evalData),
      makeAdultSkillsChecklist(reg, cls),
      makeInfantSkillsChecklist(reg, cls),
    ]);

    const zip = new JSZip();
    zip.file("Exam-Sheet.pdf",                     exam);
    zip.file("Course-Evaluation.pdf",              eval_);
    zip.file("Adult-CPR-AED-Skills-Checklist.pdf", adultChecklist);
    zip.file("Infant-CPR-Skills-Checklist.pdf",    infantChecklist);
    if (quizData?.passed) {
      const quizPdf = await fillQuizResults(reg, cls, {
        version: quizData.version,
        answers: quizData.answers as Record<string, string>,
        score:   Number(quizData.score),
        passed:  Boolean(quizData.passed),
      });
      zip.file("Written-Exam-Results.pdf", quizPdf);
    }

    const buf      = await zip.generateAsync({ type: "nodebuffer" });
    const slug     = `${reg.first_name}_${reg.last_name}`.replace(/[^a-zA-Z0-9_]/g, "_");
    const filename = `${slug}-Forms.zip`;

    return new NextResponse(buf as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Forms generation error:", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
