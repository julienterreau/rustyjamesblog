import { listReactions, setReaction } from "@/lib/reviews/db";
import { hasReview, listReviews } from "@/lib/reviews/list";
import { REACTIONS } from "@/lib/reviews/types";
import { clientIp, isBot, visitorHash } from "@/lib/visits/classify";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "rj_avis";
const NO_STORE = { "cache-control": "no-store" };

function voter(request: NextRequest) {
  const value = request.cookies.get(COOKIE)?.value ?? "";
  return /^[0-9a-f-]{36}$/.test(value) ? value : null;
}

/** Réactions de tous les avis, avec celles de ce navigateur. */
export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await listReactions(voter(request)), { headers: NO_STORE });
  } catch {
    console.error("Réactions illisibles.");
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  if (isBot(request.headers.get("user-agent") ?? "")) return NextResponse.json({ ok: false }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { id?: unknown; emoji?: unknown; active?: unknown } | null;
  const emoji = REACTIONS.find((item) => item === body?.emoji);
  if (!emoji || typeof body?.id !== "string" || typeof body.active !== "boolean") {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  try {
    if (!hasReview((await listReviews()).reviews, body.id)) return NextResponse.json({ ok: false }, { status: 404 });

    const voterId = voter(request) ?? randomUUID();
    const ip = clientIp(request.headers);
    await setReaction({
      reviewId: body.id,
      emoji,
      voterId,
      networkHash: ip ? visitorHash(ip, "reaction") : null,
      active: body.active,
    });

    const response = NextResponse.json(await listReactions(voterId), { headers: NO_STORE });
    response.cookies.set(COOKIE, voterId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
    });
    return response;
  } catch {
    console.error("Réaction non enregistrée.");
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
}
