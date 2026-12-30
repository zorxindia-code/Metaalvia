import { deleteImage, uploadImage } from "@/lib/cloudinary";
import { db } from "@/lib/db";
import {
  readProduct,
  recordProduct,
  toProductRow,
  withCategory,
} from "@/lib/products";
import { orNotFound } from "@/lib/inputs";
import { keepStock } from "@/lib/stock";
import { readImageForm } from "@/lib/upload";
import { ApiError, verifyToken } from "@/lib/verify-token";

type Context = RouteContext<"/api/products/[id]">;

// Once the product is saved, an old photo that can't be deleted is only
// clutter. deleteImage logs it, and the request still succeeds.
// Raw materials may have none.
const discardImage = async (publicId: string) => {
  if (publicId) await deleteImage(publicId).catch(() => {});
};

/** Admin only: change a product. Without a new photo, it keeps the old one. */
export const PUT = verifyToken(async (request, context: Context, admin) => {
  const { id } = await context.params;
  const { fields, image } = await readImageForm(request);
  const old = await db.product.findUnique({ where: { id } });
  if (!old) throw new ApiError(404, "This product no longer exists.");
  const data = await readProduct(fields, old.unit);
  if (!image && !old.imageUrl && !data.isMaterial) {
    throw new ApiError(400, "Choose a photo.");
  }

  const uploaded = image && (await uploadImage(image.buffer));
  try {
    const product = await db.$transaction((tx) =>
      // Lowering the opening stock can't take away what was already sold.
      keepStock(tx, [id], async () => {
        const changed = await orNotFound(
          tx.product.update({
            where: { id },
            data: { ...data, ...uploaded },
            include: withCategory,
          }),
          "product",
        );
        await recordProduct(tx, admin, "Changed", changed, old);
        return changed;
      }),
    );
    if (uploaded) await discardImage(old.imagePublicId);
    return Response.json({ product: toProductRow(product) });
  } catch (error) {
    if (uploaded) await discardImage(uploaded.imagePublicId);
    throw error;
  }
});

/** Admin only: delete a product. Its past orders stay. */
export const DELETE = verifyToken(async (_request, context: Context, admin) => {
  const { id } = await context.params;
  const product = await db.$transaction(async (tx) => {
    const gone = await orNotFound(
      tx.product.delete({ where: { id } }),
      "product",
    );
    await recordProduct(tx, admin, "Deleted", gone);
    return gone;
  });
  await discardImage(product.imagePublicId);
  return Response.json({ ok: true });
});
