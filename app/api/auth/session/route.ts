import { publicUser } from "@/lib/backend";
import { ensureUsableServerSession } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await ensureUsableServerSession();

  if (!session?.user) {
    return Response.json(
      { title: "Unauthorized", status: 401 },
      { status: 401 },
    );
  }

  return Response.json(publicUser(session.user));
}
