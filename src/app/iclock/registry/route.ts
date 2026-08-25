import { admsOk } from "@/lib/zkteco-adms";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Some F18 / ADMS firmware registers here on first connect */
export async function GET() {
  return admsOk();
}

export async function POST() {
  return admsOk();
}
