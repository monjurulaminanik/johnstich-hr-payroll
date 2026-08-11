import { admsOk } from "@/lib/zkteco-adms";

export const dynamic = "force-dynamic";

/** Device connectivity test */
export async function GET() {
  return admsOk("Jhonstitch ADMS online");
}

export async function POST() {
  return admsOk("Jhonstitch ADMS online");
}
