import type { LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import maaliStyles from "../styles/maali.css?url";
import { requireAdmin } from "../services/auth/admin-context.server";

export const links = () => [{ rel: "stylesheet", href: maaliStyles }];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { staff } = await requireAdmin(request);
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    staffName: staff.name,
    role: staff.role,
  };
};

export default function App() {
  const { apiKey, staffName, role } = useLoaderData<typeof loader>();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Dashboard</s-link>
        <s-link href="/app/surveys">All Surveys</s-link>
        <s-link href="/app/surveys/new">Create Survey</s-link>
        <s-link href="/app/technicians">Technicians</s-link>
        <s-link href="/app/customers">Customers</s-link>
        <s-link href="/app/templates">Checklist Templates</s-link>
        <s-link href="/app/reports">PDF Reports</s-link>
        <s-link href="/app/whatsapp">WhatsApp Logs</s-link>
        <s-link href="/app/settings">Settings</s-link>
      </s-app-nav>
      <div className="maali-page">
        <div className="maali-userbar">
          <span>{staffName}</span>
          <span className="maali-badge" data-tone={role === "SUPER_ADMIN" ? "success" : "green"}>
            {role === "SUPER_ADMIN" ? "Owner" : "Admin"}
          </span>
          <span className="maali-avatar" aria-hidden="true">
            {staffName.trim().charAt(0).toUpperCase() || "M"}
          </span>
        </div>
        <Outlet />
      </div>
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = boundary.headers;
