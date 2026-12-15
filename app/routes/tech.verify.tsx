import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useLoaderData } from "react-router";
import { consumeLoginToken, signInResponse } from "../services/auth/technician.server";

// The link opens a confirmation page instead of signing in on GET, because
// email security scanners fetch links and would use up the one-time token.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!token) throw redirect("/tech/login");
  return { token };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const form = await request.formData();
  const staff = await consumeLoginToken(String(form.get("token") || ""));
  if (!staff) throw redirect("/tech/login?reason=expired");
  return signInResponse(request, staff.id);
};

export default function VerifyLogin() {
  const { token } = useLoaderData<typeof loader>();
  return (
    <section className="maali-card maali-tech-login">
      <div className="maali-tech-login-mark" aria-hidden="true">
        M
      </div>
      <h1>You’re almost in</h1>
      <p className="maali-note">Tap continue to open your assigned visits on this device.</p>
      <Form method="post" className="maali-form">
        <input type="hidden" name="token" value={token} />
        <button type="submit" className="maali-button maali-button-block">
          Continue
        </button>
      </Form>
    </section>
  );
}
