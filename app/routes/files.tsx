import type { LoaderFunctionArgs } from "react-router";
import { getObject, verifyFileSignature } from "../services/storage/storage.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const params = new URL(request.url).searchParams;
  const key = params.get("key") || "";
  const expires = Number(params.get("exp"));
  const sig = params.get("sig") || "";

  if (!verifyFileSignature(key, expires, sig)) {
    return new Response("This link has expired or is invalid.", { status: 403 });
  }
  const object = await getObject(key);
  if (!object) return new Response("File not found.", { status: 404 });

  return new Response(Buffer.from(object.bytes), {
    headers: {
      "Content-Type": object.contentType,
      "Cache-Control": "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
};
