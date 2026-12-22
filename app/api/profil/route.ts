import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

// Le profil est stocké dans la table « simulations » sous un nom réservé :
// aucune migration n'est nécessaire, et il suit le compte du client.
const NOM_RESERVE = "__profil_investisseur__";

// GET /api/profil?userId=xxx
export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "userId requis" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("simulations")
    .select("data, updated_at")
    .eq("user_id", userId)
    .eq("name", NOM_RESERVE)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ profil: data?.data ?? null, majLe: data?.updated_at ?? null });
}

// POST /api/profil  { userId, profil }
export async function POST(req: NextRequest) {
  const { userId, profil } = await req.json();
  if (!userId || !profil) return NextResponse.json({ error: "userId et profil requis" }, { status: 400 });

  const { error } = await supabaseAdmin
    .from("simulations")
    .upsert(
      { user_id: userId, name: NOM_RESERVE, data: profil, updated_at: new Date().toISOString() },
      { onConflict: "user_id,name" },
    );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE /api/profil  { userId }
export async function DELETE(req: NextRequest) {
  const { userId } = await req.json();
  if (!userId) return NextResponse.json({ error: "userId requis" }, { status: 400 });

  const { error } = await supabaseAdmin
    .from("simulations")
    .delete()
    .eq("user_id", userId)
    .eq("name", NOM_RESERVE);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
