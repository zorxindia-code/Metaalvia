import "server-only";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { ApiError } from "./verify-token";

function client() {
  const cloud_name = process.env.CLOUDINARY_CLOUD_NAME;
  const api_key = process.env.CLOUDINARY_API_KEY;
  const api_secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud_name || !api_key || !api_secret) {
    throw new ApiError(
      503,
      "Image uploads aren't set up yet. Add the CLOUDINARY_ values to .env.",
    );
  }
  cloudinary.config({ cloud_name, api_key, api_secret, secure: true });
  return cloudinary;
}

export async function uploadImage(file: Buffer) {
  const { uploader } = client();
  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      uploader
        .upload_stream(
          {
            folder: "metaalvia",
            resource_type: "image",
            // Cloudinary checks the real contents, not just the file's label.
            allowed_formats: ["jpg", "png", "webp", "gif"],
            timeout: 60_000,
          },
          (error, uploaded) =>
            uploaded ? resolve(uploaded) : reject(error),
        )
        .end(file);
    });
    return { imageUrl: result.secure_url, imagePublicId: result.public_id };
  } catch (error) {
    console.error("Cloudinary upload failed:", error);
    if ((error as { http_code?: number } | undefined)?.http_code === 400) {
      throw new ApiError(400, "That file isn't a valid image. Try another one.");
    }
    throw new ApiError(502, "The image couldn't be uploaded. Try again.");
  }
}

export async function deleteImage(publicId: string) {
  const { uploader } = client();
  try {
    // "not found" is fine too: the image is already gone.
    const { result } = await uploader.destroy(publicId, { invalidate: true });
    if (result !== "ok" && result !== "not found") throw new Error(result);
  } catch (error) {
    console.error("Cloudinary delete failed:", error);
    throw new ApiError(502, "The image couldn't be deleted. Try again.");
  }
}
