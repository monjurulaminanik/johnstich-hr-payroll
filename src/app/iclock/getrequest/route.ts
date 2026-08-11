import { NextRequest } from "next/server";
import { admsOk } from "@/lib/zkteco-adms";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** ZKTeco polls this for pending commands — return OK / empty */
export async function GET(req: NextRequest) {
  void req;
  return admsOk();
}

export async function POST(req: NextRequest) {
  void req;
  return admsOk();
}
