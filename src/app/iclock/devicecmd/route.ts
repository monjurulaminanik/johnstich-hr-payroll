import { admsOk } from "@/lib/zkteco-adms";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Firmware polls for pending commands after ATTLOG upload */
export async function GET() {
  return admsOk();
}

export async function POST() {
  return admsOk();
}
