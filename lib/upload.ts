import "server-only";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import type { Request as ExpressRequest, Response as ExpressResponse } from "express";
import multer from "multer";
import { clean } from "./text";
import { ApiError } from "./verify-token";

const MAX_IMAGE_MB = 5;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const parseImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_MB * 1024 * 1024,
    files: 1,
    fields: 20,
    fieldSize: 10 * 1024,
  },
  fileFilter: (_request, file, done) => {
    if (IMAGE_TYPES.includes(file.mimetype)) done(null, true);
    else done(new ApiError(400, "Choose a JPG, PNG, WebP or GIF image."));
  },
}).single("image");

/** Reads a multipart form with Multer: text fields plus an optional `image`. */
export async function readImageForm(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  if (!request.body || !type.startsWith("multipart/form-data")) {
    throw new ApiError(400, "Send the form as multipart/form-data.");
  }

  // Multer expects a Node request; route handlers get a Web one. It only needs
  // the body as a stream and the headers.
  const nodeRequest = Object.assign(
    Readable.fromWeb(request.body as ReadableStream),
    { headers: Object.fromEntries(request.headers) },
  ) as unknown as ExpressRequest;

  await new Promise<void>((resolve, reject) => {
    parseImage(nodeRequest, {} as ExpressResponse, (error: unknown) => {
      if (!error) return resolve();
      if (error instanceof ApiError) return reject(error);
      if (error instanceof multer.MulterError) {
        return reject(
          error.code === "LIMIT_FILE_SIZE"
            ? new ApiError(413, `Choose an image under ${MAX_IMAGE_MB} MB.`)
            : new ApiError(400, "Send one image at a time."),
        );
      }
      reject(new ApiError(400, "The upload didn't finish. Try again."));
    });
  });

  const fields = Object.fromEntries(
    Object.entries(nodeRequest.body ?? {}).map(([name, value]) => [
      name,
      clean(value),
    ]),
  );
  return { fields, image: nodeRequest.file };
}
