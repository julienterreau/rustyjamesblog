import { clientIp, isBot, visitorHash } from "@/lib/visits/classify";
import { addLike, readLikes, removeLike } from "@/lib/visits/likes";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "rj_like";
const NO_STORE = { "cache-control": "no-store" };

function likeId(request: NextRequest) {
  const value = request.cookies.get(COOKIE)?.value ?? "";
  return /^[0-9a-f-]{36}$/.test(value) ? value : null;
}

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await readLikes(likeId(request)), { headers: NO_STORE });
  } catch {
    console.error("Likes illisibles.");
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  if (isBot(request.headers.get("user-agent") ?? "")) return NextResponse.json({ ok: false }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { liked?: unknown } | null;
  if (typeof body?.liked !== "boolean") return NextResponse.json({ ok: false }, { status: 400 });

  try {
    const known = likeId(request);
    const id = known ?? randomUUID();
    if (body.liked) {
      const ip = clientIp(request.headers);
      await addLike(id, ip ? visitorHash(ip, "like") : null);
    } else if (known) {
      await removeLike(known);
    }

    const state = await readLikes(id);
    if (state.liked !== body.liked) return NextResponse.json({ ok: false }, { status: 429, headers: NO_STORE });

    const response = NextResponse.json(state, { headers: NO_STORE });
    if (body.liked) {
      response.cookies.set(COOKIE, id, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 400,
      });
    }
    return response;
  } catch {
    console.error("Like non enregistré.");
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
}
