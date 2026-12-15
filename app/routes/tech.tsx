import type { LoaderFunctionArgs } from "react-router";
import { Form, Link, Outlet, useLoaderData } from "react-router";
import maaliStyles from "../styles/maali.css?url";
import { currentTechnician } from "../services/auth/technician.server";

export const links = () => [{ rel: "stylesheet", href: maaliStyles }];

export const meta = () => [{ title: "MAALI technician portal" }];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const staff = await currentTechnician(request);
  return {
    name: staff?.name ?? null,
    company: staff?.shop.settings?.companyName ?? "MAALI",
  };
};

export default function TechnicianLayout() {
  const { name, company } = useLoaderData<typeof loader>();
  return (
    <div className="maali-page maali-tech">
      <header className="maali-tech-header">
        <Link to="/tech" className="maali-tech-brand">
          {company}
          <span className="maali-tech-brand-sub">Technician</span>
        </Link>
        {name ? (
          <Form method="post" action="/tech/logout" className="maali-actions">
            <span className="maali-avatar" aria-hidden="true">
              {name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="maali-note">{name}</span>
            <button type="submit" className="maali-button-secondary">
              Sign out
            </button>
          </Form>
        ) : null}
      </header>
      <main className="maali-tech-main">
        <Outlet />
      </main>
    </div>
  );
}
