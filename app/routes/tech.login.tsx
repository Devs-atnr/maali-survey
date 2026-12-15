import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useActionData, useLoaderData } from "react-router";
import { emailConfigured } from "../services/email.server";
import {
  currentTechnician,
  EMAIL_LINK_MINUTES,
  requestEmailLogin,
} from "../services/auth/technician.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  if (await currentTechnician(request)) throw redirect("/tech");
  const reason = new URL(request.url).searchParams.get("reason");
  return {
    emailEnabled: emailConfigured(),
    expired: reason === "expired",
    linkMinutes: EMAIL_LINK_MINUTES,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const form = await request.formData();
  const email = String(form.get("email") || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter a valid email address.", sent: false };
  }
  const { emailEnabled } = await requestEmailLogin(email);
  if (!emailEnabled) {
    return {
      error: "Email sign-in is not set up yet. Ask your admin to copy a login link for you from the Technicians page.",
      sent: false,
    };
  }
  return { error: null, sent: true };
};

export default function TechnicianLogin() {
  const { emailEnabled, expired, linkMinutes } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <section className="maali-card maali-tech-login">
      <div className="maali-tech-login-mark" aria-hidden="true">
        M
      </div>
      <h1>Technician sign in</h1>
      <p className="maali-note">We’ll email you a one-time link. No password needed.</p>
      {expired ? (
        <p className="maali-warning">That login link has expired or was already used. Request a new one.</p>
      ) : null}
      {result?.error ? <p className="maali-error">{result.error}</p> : null}
      {result?.sent ? (
        <p className="maali-success">
          If that email belongs to an active technician, a login link is on its way. It
          expires in {linkMinutes} minutes.
        </p>
      ) : null}
      {!emailEnabled ? (
        <p className="maali-info">
          Email sign-in isn’t set up yet. Ask your admin to copy a login link for you from
          the Technicians page in the MAALI Shopify app.
        </p>
      ) : null}
      <Form method="post" className="maali-form">
        <label>
          Work email
          <input type="email" name="email" autoComplete="email" inputMode="email" required />
        </label>
        <button type="submit" className="maali-button maali-button-block">
          Email me a login link
        </button>
      </Form>
    </section>
  );
}
