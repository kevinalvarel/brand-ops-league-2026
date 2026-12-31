import { streamVideo } from "@/lib/media/video-service";
import { ApiController } from "@/lib/server/api-handler";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id: draftId } = await context.params;
    ApiController.validateUuid(draftId, "ID draf tidak valid.");
    const { brand } = await ApiController.requireActiveBrand();
    return streamVideo({
      brandId: brand.id,
      draftId,
      range: request.headers.get("range"),
    });
  });
}
