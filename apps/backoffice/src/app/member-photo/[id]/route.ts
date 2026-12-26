import { cookies } from "next/headers";
import { API_URL, SESSION_COOKIE } from "@/lib/api";

/** Photo de profil d'un membre : relaie l'API avec le jeton de la session, que le navigateur ne voit jamais. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const { id } = await params;
  if (!token || !/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const res = await fetch(`${API_URL}/admin/users/${id}/photo`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return new Response(null, { status: res?.status ?? 502 });
  return new Response(res.body, {
    headers: {
      "Content-Type": res.headers.get("Content-Type") ?? "image/jpeg",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
