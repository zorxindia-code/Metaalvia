import { answer, isAssistantOn, readChat } from "@/lib/assistant";
import { readBody } from "@/lib/inputs";
import { ApiError, verifyToken } from "@/lib/verify-token";

/** Admin only: answer a question about the business. Changes nothing. */
export const POST = verifyToken(async (request, _context, admin) => {
  if (!isAssistantOn()) throw new ApiError(404, "The assistant is switched off.");
  const chat = readChat(await readBody(request));
  return Response.json(await answer(chat, admin));
});
