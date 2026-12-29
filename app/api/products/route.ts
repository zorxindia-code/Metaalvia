import { deleteImage, uploadImage } from "@/lib/cloudinary";
import { db } from "@/lib/db";
import { once } from "@/lib/once";
import {
  readProduct,
  recordProduct,
  toProductRow,
  withCategory,
} from "@/lib/products";
import { readImageForm } from "@/lib/upload";
import { ApiError, verifyToken } from "@/lib/verify-token";

/** Admin only: add a product with its photo. */
export const POST = verifyToken(async (request, _context, admin) => {
  const { fields, image } = await readImageForm(request);
  const data = await readProduct(fields);
  // Only a raw material can do without: it's never in the shop.
  if (!image && !data.isMaterial) throw new ApiError(400, "Choose a photo.");

  return once(request, admin.id, async () => {
    const uploaded = image
      ? await uploadImage(image.buffer)
      : { imageUrl: "", imagePublicId: "" };
    try {
      const product = await db.$transaction(async (tx) => {
        const added = await tx.product.create({
          data: { ...data, ...uploaded },
          include: withCategory,
        });
        await recordProduct(tx, admin, "Added", added);
        return added;
      });
      return { product: toProductRow(product) };
    } catch (error) {
      if (image) await deleteImage(uploaded.imagePublicId).catch(() => {});
      throw error;
    }
  });
});
